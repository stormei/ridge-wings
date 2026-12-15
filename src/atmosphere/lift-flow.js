import * as THREE from 'three';
import {airflowColor} from '../flight/airflow-color.js';

const COUNT=660, RANGE=1500, SPEED=6, SAMPLES_PER_FRAME=18;
const PLUME_COUNT=460, PLUME_RANGE=4600, PLUME_SPEED=8;
const PLUME_LEVELS=[.50,.08,.92,.30,.70,.17,.84,.40,.60,.23,.77,.12,.36,.65,.88];
const WAKE_POINTS=9, WAKE_STRIDE=5;
const BAND_RANGE=4200, BAND_SPACING=270, BAND_LAYERS=[105,255,455], BAND_SAMPLES_PER_FRAME=4;
const BAND_SHIFTS=[0,.5];
const BAND_INFILL=[1/3,2/3];
const INFILL_SHIFT=[0];
const clamp01=value=>Math.min(1,Math.max(0,value));

// World-aligned samples reveal the shape of a lift band as the camera turns.
// An offset in the second layer keeps its points from stacking vertically.
const bandOffsets=[];
const cells=Math.ceil(BAND_RANGE/BAND_SPACING);
for(let z=-cells;z<=cells;z++){
 for(let x=-cells;x<=cells;x++){
  const distance=Math.hypot(x,z)*BAND_SPACING;
  if(distance<=BAND_RANGE)bandOffsets.push({x:x*BAND_SPACING,z:z*BAND_SPACING,distance});
 }
}
bandOffsets.sort((a,b)=>a.distance-b.distance);

const vertexShader=`
 attribute vec3 start;
 attribute vec3 end;
 attribute vec4 tint;
 attribute float widthScale;
 attribute vec2 trailProgress;
 uniform vec2 viewport;
 uniform vec3 aircraftPosition;
 varying vec4 vTint;
 varying vec2 vTrail;
 varying float vFar;
 void main(){
  vec4 tail=projectionMatrix*modelViewMatrix*vec4(start,1.);
  vec4 head=projectionMatrix*modelViewMatrix*vec4(end,1.);
  vTint=tint;
  vTrail=vec2(mix(trailProgress.x,trailProgress.y,position.x),position.y);
  vFar=smoothstep(550.,1500.,distance((start+end)*.5,aircraftPosition));
  if(tail.w<=0.||head.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 direction=(head.xy/head.w-tail.xy/tail.w)*viewport;
  vec2 normal=vec2(-direction.y,direction.x)/max(length(direction),.01);
  gl_Position=mix(tail,head,position.x);
  float width=mix(1.25,3.1,tint.a)*mix(.56,1.,vTrail.x)*widthScale*mix(1.10,.88,vFar);
  gl_Position.xy+=position.y*normal*width*gl_Position.w/viewport;
 }`;
const fragmentShader=`
 uniform float farBrightness;
 varying vec4 vTint;
 varying vec2 vTrail;
 varying float vFar;
 void main(){
  float side=abs(vTrail.y);
  float coverage=1.-smoothstep(.53,1.,side);
  float core=1.-smoothstep(.20,.74,side);
  float head=smoothstep(.70,1.,vTrail.x);
  vec3 leadingColor=mix(vTint.rgb,vec3(1.),head*.27);
  vec3 edgeColor=mix(vec3(.022,.035,.062),vTint.rgb,.40);
  vec3 color=mix(edgeColor,leadingColor,core);
  float gap=smoothstep(.80,.98,fract(vTrail.x*3.15));
  // Increase the contrast of distant blue sink without changing the strand
  // width, hue or the dashed distance cue. Both channel tests exclude pink
  // lift and nearly level cyan flow from the extra boost.
  float blueSink=smoothstep(.12,.34,vTint.b-vTint.g)*smoothstep(.12,.44,vTint.b-vTint.r);
  float contrast=mix(1.,farBrightness*(1.16+.34*blueSink),vFar);
  float opacity=min(1.,vTint.a*contrast);
  float alpha=smoothstep(0.,.44,vTrail.x)*coverage*opacity*mix(.54,1.,core)*(1.-vFar*gap*.54);
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
 }`;

export function createLiftFlow(scene,canvas){
 const streaksPerCell=BAND_SHIFTS.length+2*BAND_INFILL.length;
 const capacity=COUNT+PLUME_COUNT*(WAKE_POINTS-1)+(2*cells+5)**2*BAND_LAYERS.length*streaksPerCell;
 const starts=new Float32Array(capacity*3),ends=new Float32Array(capacity*3);
 const colors=new Float32Array(capacity*4),widths=new Float32Array(capacity),progress=new Float32Array(capacity*2);
 const geometry=new THREE.InstancedBufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([
  0,-1,0, 1,-1,0, 0,1,0,
  0,1,0, 1,-1,0, 1,1,0
 ],3));
 for(const [name,array,size] of [['start',starts,3],['end',ends,3],['tint',colors,4],['widthScale',widths,1],['trailProgress',progress,2]]){
  geometry.setAttribute(name,new THREE.InstancedBufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage));
 }
 const viewport=new THREE.Vector2(1,1);
 const aircraftPosition=new THREE.Vector3();
 const farBrightness={value:1};
 const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{viewport:{value:viewport},aircraftPosition:{value:aircraftPosition},farBrightness},
  side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false});
 const trails=new THREE.Mesh(geometry,material);
 trails.name='soaring airflow';trails.frustumCulled=false;trails.visible=false;
 scene.add(trails);

 const particles=Array.from({length:COUNT},(_,index)=>({x:0,y:0,z:0,east:0,up:0,north:0,life:0,duration:0,
  wake:index<PLUME_COUNT?new Float32Array(WAKE_POINTS*WAKE_STRIDE):null,slice:index%PLUME_LEVELS.length,rim:Math.floor(index/PLUME_LEVELS.length)%5<2,wakeCount:0,wakeHead:0,nextWake:0}));
 const thermalSlices=Array.from(PLUME_LEVELS,()=>[]);
 let cursor=0,lastTime,nextSources=0,sliceCursor=0,sources=[],enabled=false,visibleThermals=0,visibleThermalSink=0;
 let plumeFloor=0,plumeCeiling=0,completedPlumeScan=false;
 let bandCursor=0,bandCenterX,bandCenterZ,visibleBands=0;
 const bands=new Map();
 const infill={};
 const color=new THREE.Color();

 function scanBand(focus,height,sample,time){
  if(bandCenterX===undefined||Math.hypot(focus.x-bandCenterX,focus.z-bandCenterZ)>BAND_SPACING*2){
   bandCenterX=Math.round(focus.x/BAND_SPACING)*BAND_SPACING;
   bandCenterZ=Math.round(focus.z/BAND_SPACING)*BAND_SPACING;
   bandCursor=0;
   for(const [key,band] of bands)if(Math.hypot(band.x-bandCenterX,band.z-bandCenterZ)>BAND_RANGE+BAND_SPACING)bands.delete(key);
  }
  const layer=bandCursor%BAND_LAYERS.length;
  const offset=bandOffsets[Math.floor(bandCursor/BAND_LAYERS.length)];
  bandCursor=(bandCursor+1)%(bandOffsets.length*BAND_LAYERS.length);
  const gridX=bandCenterX+offset.x,gridZ=bandCenterZ+offset.z;
  const x=gridX+layer*BAND_SPACING*.46,z=gridZ+layer*BAND_SPACING*.46;
  const key=`${gridX}:${gridZ}:${layer}`;
  const y=height(x,z)+BAND_LAYERS[layer];
  if(!Number.isFinite(y)){bands.delete(key);return;}
  const air=sample({x,y,z});
  const mechanical=air.ridge+(air.wave??0);
  const previous=bands.get(key);
  // Base eligibility on terrain-driven flow. Use the actual vertical air
  // velocity for the streaks, with some smoothing between visits to a cell.
  const strength=previous?previous.up*.3+air.up*.7:air.up;
  if(![mechanical,air.east,air.north,strength].every(Number.isFinite)||Math.abs(mechanical)<.22||Math.abs(strength)<.36){
   bands.delete(key);
   return;
  }
  const neighbours=previous?.neighbours??[`${gridX+BAND_SPACING}:${gridZ}:${layer}`,`${gridX}:${gridZ+BAND_SPACING}:${layer}`];
  bands.set(key,{x,y,z,east:air.east,up:strength,north:air.north,mechanical,time,neighbours,phase:((x*.009+z*.013)%1+1)%1});
 }

 function writeStreak(index,p,length,alpha,tint,widthScale,offset=0){
  const x=p.x+p.east*offset,y=p.y+p.up*offset,z=p.z-p.north*offset;
  starts[index*3]=x-p.east*length;starts[index*3+1]=y-p.up*length;starts[index*3+2]=z+p.north*length;
  ends[index*3]=x;ends[index*3+1]=y;ends[index*3+2]=z;
  colors[index*4]=tint.r;colors[index*4+1]=tint.g;colors[index*4+2]=tint.b;colors[index*4+3]=alpha;
  widths[index]=widthScale;
  progress[index*2]=0;progress[index*2+1]=1;
 }

 function writeBand(index,p,focus,time,shifts,width,opacity=1){
  const distance=Math.hypot(p.x-focus.x,p.y-focus.y,p.z-focus.z);
  const fade=clamp01((distance-260)/690)*clamp01((BAND_RANGE-distance)/520)*clamp01((26+p.time-time)/6);
  if(fade<=0)return index;
  const speed=Math.hypot(p.east,p.up,p.north);
  const length=Math.min(205,Math.max(48,speed*18))/speed;
  const travelTime=Math.min(24,195/speed);
  const intensity=clamp01((Math.abs(p.up)-.33)/1.05);
  const tint=airflowColor(color,p.up);
  for(const shift of shifts){
   const phase=(time*.42+p.phase+shift)%1;
   const alpha=fade*opacity*(.54+intensity*.45)*Math.min(1,phase*8,(1-phase)*8);
   writeStreak(index++,p,length,alpha,tint,width,(phase-.5)*travelTime+length*.5);
  }
  return index;
 }

 function seed(p,focus,height){
  const layer=thermalSlices[p.slice];
  const pool=layer.length||!completedPlumeScan?layer:sources;
  const source=p.wake&&pool.length?pool[Math.floor(Math.random()*pool.length)]:null;
  const angle=Math.random()*2*Math.PI;
  const spread=p.rim?Math.sqrt(1.75**2+Math.random()*(3.4**2-1.75**2)):1.25*Math.sqrt(Math.random());
  const radius=source?Math.max(45,source.radius)*spread:Math.sqrt(Math.random())*RANGE;
  p.x=(source?.x??focus.x)+Math.cos(angle)*radius;
  p.z=(source?.z??focus.z)+Math.sin(angle)*radius;
  const ground=height(p.x,p.z)+22;
  const bottom=Math.max(ground,source?source.y-105:focus.y-650);
  const top=source?Math.min(source.y+105,source.top??Infinity):focus.y+650;
  p.y=bottom+Math.random()*Math.max(0,top-bottom);
  p.plume=Boolean(source)&&bottom<top;
  p.wakeCount=0;p.wakeHead=0;p.nextWake=0;
  p.east=p.up=p.north=p.thermal=0;
  const scanPending=p.wake&&!completedPlumeScan;
  p.life=p.duration=p.plume?6+Math.random()*3:(scanPending?.4:1.8+Math.random()*2.6);
 }

 function writeThermalWake(index,p,time,fade){
  // Draw the integrated particle path. Several short segments let a strand
  // turn through shear while retaining the measured flow sign along its tail.
  const wake=p.wake;
  for(let step=0;fade>.01&&step<p.wakeCount;step++){
   const tail=((p.wakeHead-1-step+WAKE_POINTS)%WAKE_POINTS)*WAKE_STRIDE;
   const head=((p.wakeHead-step+WAKE_POINTS)%WAKE_POINTS)*WAKE_STRIDE;
   const x=step?wake[head]:p.x,y=step?wake[head+1]:p.y,z=step?wake[head+2]:p.z;
   if(Math.hypot(x-wake[tail],y-wake[tail+1],z-wake[tail+2])<.7)continue;
   const up=wake[tail+3],thermal=wake[tail+4];
   const strength=up<0?clamp01((-thermal-.035)/.24):clamp01((thermal-.095)/.48);
   if(strength<=0||Math.abs(up)<.065||(y-wake[tail+1])*up<=0)continue;
   const tint=airflowColor(color,up);
   starts[index*3]=wake[tail];starts[index*3+1]=wake[tail+1];starts[index*3+2]=wake[tail+2];
   ends[index*3]=x;ends[index*3+1]=y;ends[index*3+2]=z;
   const alpha=fade*(.34+.66*strength);
   colors[index*4]=tint.r;colors[index*4+1]=tint.g;colors[index*4+2]=tint.b;colors[index*4+3]=alpha;
   progress[index*2]=1-(step+1)/(WAKE_POINTS-1);
   progress[index*2+1]=1-step/(WAKE_POINTS-1);
   widths[index++]=.96;
   if(up<0)visibleThermalSink++;
  }
  if(time>=p.nextWake){
   p.nextWake=time+.63;
   const offset=p.wakeHead*WAKE_STRIDE;
   wake[offset]=p.x;wake[offset+1]=p.y;wake[offset+2]=p.z;wake[offset+3]=p.up;wake[offset+4]=p.thermal;
   p.wakeHead=(p.wakeHead+1)%WAKE_POINTS;
   p.wakeCount=Math.min(WAKE_POINTS-1,p.wakeCount+1);
  }
  return index;
 }
 return {
  update({time,active,focus,height,sample,getSources,getThermalCeiling,ridgeBands=true}){
   trails.visible=active;
   if(!active){enabled=false;return;}
   const reset=!enabled||time<lastTime;
   const dt=reset?0:Math.min(.05,time-lastTime);
   if(!reset&&dt<=0)return;
   enabled=true;lastTime=time;
   viewport.set(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight));
   aircraftPosition.copy(focus);
   if(reset){
    cursor=0;
    for(const p of particles)p.life=0;
    bandCursor=0;bandCenterX=undefined;bands.clear();
    sliceCursor=0;completedPlumeScan=false;
    for(const slice of thermalSlices)slice.length=0;
   }
   if(reset||time>=nextSources){
    nextSources=time+.16;
    if(sliceCursor===0){
     const grounds=[];
     for(const x of [-3000,0,3000])for(const z of [-3000,0,3000])grounds.push(height(focus.x+x,focus.z+z));
     plumeFloor=Math.min(focus.y-60,...grounds.filter(Number.isFinite))+55;
     plumeCeiling=getThermalCeiling?.()??Math.max(focus.y+900,plumeFloor+1800);
    }
    const y=plumeFloor+(plumeCeiling-plumeFloor)*PLUME_LEVELS[sliceCursor];
    // Resolve the core independently at each height so drifting or tilted
    // thermals occupy a volume instead of projecting one flat lift circle.
    thermalSlices[sliceCursor]=getSources({x:focus.x,y,z:focus.z})
     .filter(s=>y>(s.ground??-Infinity)+60&&y<(s.top??Infinity)-25&&Math.hypot(s.x-focus.x,s.z-focus.z)<PLUME_RANGE&&s.strength>.28)
     .sort((a,b)=>Math.hypot(a.x-focus.x,a.z-focus.z)-Math.hypot(b.x-focus.x,b.z-focus.z))
     .slice(0,4).map(s=>({...s,y}));
    sliceCursor=(sliceCursor+1)%PLUME_LEVELS.length;
    if(sliceCursor===0)completedPlumeScan=true;
    sources=thermalSlices.flat();
   }
   // Amortize calls to the full three-dimensional flight weather sampler.
   const sampleStart=performance.now();
   for(let n=0;ridgeBands&&n<BAND_SAMPLES_PER_FRAME&&(n===0||performance.now()-sampleStart<.8);n++){
    scanBand(focus,height,sample,time);
   }
   for(let n=0;n<SAMPLES_PER_FRAME&&(n===0||performance.now()-sampleStart<1.8);n++){
    const p=particles[cursor];cursor=(cursor+1)%COUNT;
    if(p.life<=0)seed(p,focus,height);
    if(Math.hypot(p.x-focus.x,p.z-focus.z)>(p.plume?PLUME_RANGE:RANGE)*1.12||p.y<=height(p.x,p.z)+7){
     p.life=0;
     continue;
    }
    const {east,up,north,thermal=0}=sample(p);
    if(![east,up,north].every(Number.isFinite)){p.life=0;continue;}
    p.east=east;p.up=up;p.north=north;p.thermal=thermal;
   }

   let count=0;
   visibleThermals=0;visibleThermalSink=0;
   for(const p of particles){
    p.life-=dt;
    const speed=Math.hypot(p.east,p.up,p.north);
    if(p.life<=0||speed<.12)continue;
    const distance=Math.hypot(p.x-focus.x,p.y-focus.y,p.z-focus.z);
    const travel=dt*(p.plume?PLUME_SPEED:SPEED);
    p.x+=p.east*travel;p.y+=p.up*travel;p.z-=p.north*travel;
    const lifeFade=Math.min(1,p.life*2,(p.duration-p.life)*3);
    if(p.plume){
     const fade=lifeFade*clamp01((PLUME_RANGE*1.08-distance)/550)*clamp01((distance-45)/125);
     const before=count;
     count=writeThermalWake(count,p,time,fade);
     visibleThermals+=count-before;
     continue;
    }
    const length=Math.min(85,Math.max(10,speed*9))/speed;
    airflowColor(color,p.up);
    const alpha=lifeFade*Math.min(.99,.5+Math.abs(p.up)*.72)*Math.max(0,Math.min(1,(RANGE*1.12-distance)/260,(distance-45)/125));
    writeStreak(count++,p,length,alpha,color,1);
   }
   const nearCount=count;
   for(const [key,p] of bands){
    if(time-p.time>26){bands.delete(key);continue;}
    if(!ridgeBands)break;
    count=writeBand(count,p,focus,time,BAND_SHIFTS,1.75);
    for(const neighbour of p.neighbours){
     const other=bands.get(neighbour);
     // Interpolate only across adjacent samples with consistent flow. A
     // neutral cell or a windward-to-lee transition leaves a visible break.
     if(!other||p.up*other.up<=0||p.mechanical*other.mechanical<=0||Math.abs(p.y-other.y)>175)continue;
     infill.time=Math.min(p.time,other.time);
     for(const t of BAND_INFILL){
      infill.x=p.x+(other.x-p.x)*t;
      infill.y=p.y+(other.y-p.y)*t;
      infill.z=p.z+(other.z-p.z)*t;
      infill.east=p.east+(other.east-p.east)*t;
      infill.north=p.north+(other.north-p.north)*t;
      infill.up=p.up+(other.up-p.up)*t;
      infill.phase=(p.phase+t*.7)%1;
      count=writeBand(count,infill,focus,time,INFILL_SHIFT,1.5,.84);
     }
    }
   }
   visibleBands=count-nearCount;
   geometry.instanceCount=count;
   if(count>0)for(const name of ['start','end','tint','widthScale','trailProgress']){
    const attribute=geometry.attributes[name];
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate=true;
   }
  },
  setFarBrightness(percent){
   if(Number.isFinite(percent))farBrightness.value=Math.min(250,Math.max(25,percent))/100;
  },
  get visibleCount(){return enabled?geometry.instanceCount:0;},
  get bandCount(){return enabled?visibleBands:0;},
  get thermalCount(){return enabled?visibleThermals:0;},
  get thermalSinkCount(){return enabled?visibleThermalSink:0;},
  get streakGeometry(){return geometry;},
  dispose(){scene.remove(trails);geometry.dispose();material.dispose();}
 };
}
