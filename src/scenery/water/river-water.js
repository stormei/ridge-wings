import * as T from 'three';

// OSM ways are ordered downstream. Width without an explicit tag is only a
// conservative visualization estimate. Do not treat it as a mapped bank.
export function importRiverWays(osm,origin){
 const cos=Math.cos(origin.lat*Math.PI/180);
 return (osm.elements||[]).filter(w=>w.type==='way'&&w.tags?.waterway==='river'&&w.geometry?.length>1&&w.tags.tunnel!=='yes').map(w=>({
  id:w.id,name:w.tags.name||'River',width:Math.min(100,Math.max(2,parseFloat(w.tags.width)||8)),estimatedWidth:!parseFloat(w.tags.width),
  points:w.geometry.map(p=>[(p.lon-origin.lon)*111320*cos,(origin.lat-p.lat)*111320])
 }));
}

export function riverGeometry(river,height,{elvis=false,fitBanks=false}={}){
 if(elvis)return elvisGeometry(river,height,fitBanks);
 const points=[];let distance=0;
 for(let i=1;i<river.points.length;i++){
  const a=river.points[i-1],b=river.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.1)continue;
  const steps=Math.ceil(length/15);
  for(let j=0;j<steps;j++){const t=j/steps,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;points.push([x,height(x,z)+.18,z,distance+length*t]);}
  distance+=length;
 }
 if(points.length<2)return null;
 const end=river.points.at(-1);points.push([end[0],height(...end)+.18,end[1],distance]);
 const positions=[],uv=[],slope=[],directions=[],widths=[],index=[];
 for(let i=0;i<points.length;i++){
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],p=points[i],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
  // Level across the channel, sloped along its sampled elevation profile.
  const grade=Math.max(0,(a[1]-b[1])/len);
  for(const side of[-1,1]){positions.push(p[0]-dz/len*river.width*.5*side,p[1],p[2]+dx/len*river.width*.5*side);uv.push((side+1)*.5,p[3]);slope.push(grade);directions.push(dx/len,dz/len);widths.push(river.width)}
  if(i<points.length-1){const k=i*2;index.push(k,k+1,k+2,k+1,k+3,k+2)}
 }
 return stripGeometry(positions,uv,slope,directions,widths,index);
}

function stripGeometry(positions,uv,slope,directions,widths,index){
 const g=new T.BufferGeometry();
 for(const [name,values,size] of [['position',positions,3],['uv',uv,2],['riverSlope',slope,1],['flowDirection',directions,2],['channelWidth',widths,1]]){
  g.setAttribute(name,new T.Float32BufferAttribute(values,size));
 }
 g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

// Join offsets use the bisector of unit directions. Weighting by segment
// length would bias the shorter bank toward the longer segment's tangent.
function join(a,b,half){
 const x=a.x+b.x,z=a.z+b.z,len=Math.hypot(x,z);
 if(len<.25)return null; // near reversal: separate square ends
 const cos=len*.5,sin=Math.sqrt(Math.max(0,1-cos*cos));
 // Keep both bank endpoints inside their respective half-segments. This
 // constrains acute mitres and prevents neighbouring joins changing order.
 const offset=Math.min(half/cos,half*2,.45*Math.min(a.length,b.length)/Math.max(sin,1e-6));
 return {x:x/len,z:z/len,offset};
}

function elvisGeometry(river,height,fitBanks){
 if(!Number.isFinite(river.width)||river.width<=0||river.points.length<2)return null;
 const half=river.width/2,segments=[];
 let start=river.points[0];
 for(const end of river.points.slice(1)){
  const dx=end[0]-start[0],dz=end[1]-start[1],length=Math.hypot(dx,dz);
  if(!Number.isFinite(length))return null;
  if(length<.1)continue;
  segments.push({start,end,length,x:dx/length,z:dz/length,offset:half});
  start=end;
 }
 if(!segments.length)return null;
 const positions=[],uv=[],slope=[],directions=[],widths=[],index=[],rows=[];
 const joins=segments.map((s,i)=>i?join(segments[i-1],s,half):null);
 joins.push(null);
 // A sharp turn on a short run can squeeze the near end enough that a
 // wider far end cuts back behind it. Limit both ends to a common bound.
 for(let i=0;i<segments.length;i++){
  const s=segments[i],from=joins[i]??{...s},to=joins[i+1]??{...s};
  const a=from.x*s.x+from.z*s.z,b=to.x*s.x+to.z*s.z;
  const tangent=Math.abs((from.x*s.z-from.z*s.x)/a)+Math.abs((to.x*s.z-to.z*s.x)/b);
  const limit=.9*s.length/Math.max(tangent,1e-6);
  from.offset=Math.min(from.offset,limit/a);
  to.offset=Math.min(to.offset,limit/b);
  s.from=from;s.to=to;
 }
 let distance=0;
 for(let i=0;i<segments.length;i++){
  const s=segments[i],{from,to}=s;
  const count=Math.ceil(s.length/(fitBanks?Math.min(5,2+half*.25):6));
  for(let j=joins[i]?1:0;j<=count;j++){
   const t=j/count,u=1-t;
   const x=u*s.start[0]+t*s.end[0],z=u*s.start[1]+t*s.end[1];
   const y=height(x,z);
   if(!Number.isFinite(y))return null;
   const along=distance+t*s.length;
   const dx=u*from.x*from.offset+t*to.x*to.offset,dz=u*from.z*from.offset+t*to.z*to.offset;
   const tx=u*from.x+t*to.x,tz=u*from.z+t*to.z,len=Math.hypot(tx,tz);
   const k=rows.length*2;
   rows.push({along,y});
   for(const side of [-1,1]){
    // Narrow an inferred bank where it would hang over a drop. Keep a
    // level section through the centre, allowing raised banks to occlude it.
    let scale=1;
    if(fitBanks){
     const edge=height(x-dz*side,z+dx*side);
     if(Number.isFinite(edge)&&edge<y-.45)scale=Math.max(.32,.45/(y-edge));
    }
    positions.push(x-dz*side*scale,y+.18,z+dx*side*scale);
    uv.push((side+1)*.5,along);
    directions.push(tx/len,tz/len);
    widths.push(2*(dx*s.x+dz*s.z));
   }
   if(j)index.push(k-2,k-1,k,k-1,k+1,k);
  }
  distance+=s.length;
 }
 // Use chainage rather than the chord across a bend. A centred secant
 // over at least 12 m on either side damps single-sample DEM noise.
 let left=0,right=0;
 for(const row of rows){
  while(left+1<rows.length&&rows[left+1].along<=row.along-12)left++;
  while(right+1<rows.length&&rows[right].along<row.along+12)right++;
  const grade=Math.max(0,(rows[left].y-rows[right].y)/(rows[right].along-rows[left].along));
  slope.push(grade,grade);
 }
 return stripGeometry(positions,uv,slope,directions,widths,index);
}

// Broad ELVIS strips can intersect several DEM triangles across their
// width. Fit short cross-sections after lake trimming and estuary fading
// so the geometry keeps all existing cuts and downstream flow vectors.
export function fitWideChannel(g,height,width){
 if(width<12||!g.index.count)return g;
 const {position,uv,reachEnd,flowDirection,riverSlope,channelWidth}=g.attributes;
 const steps=2*Math.ceil(Math.min(64,width)/8),stride=steps+1;
 const positions=[],coords=[],directions=[],grades=[],widths=[],coverage=[],index=[];
 for(let i=0;i<position.count;i+=2){
  const x=position.getX(i),z=position.getZ(i),y=position.getY(i);
  const dx=position.getX(i+1)-x,dz=position.getZ(i+1)-z;
  const end=reachEnd?.getX(i)??1;
  const w=channelWidth.getX(i);
  for(let j=0;j<=steps;j++){
   const t=j/steps,a=x+t*dx,b=z+t*dz;
   const h=height(a,b);
   const delta=Number.isFinite(h)?h+.18-y:0;
   // Retain a level surface across small variations. Fade into gravel,
   // high banks and drops instead of stretching a hard edge up the bank.
   const shore=1-T.MathUtils.smoothstep(Math.abs(delta),.12,1.1);
   const fade=T.MathUtils.smoothstep(Math.min(t,1-t),0,.34);
   const lift=T.MathUtils.clamp(delta,-.7,.7)*T.MathUtils.smoothstep(Math.abs(delta),.03,.14);
   positions.push(a,y+lift,b);
   coords.push(t,uv.getY(i));
   directions.push(flowDirection.getX(i),flowDirection.getY(i));
   grades.push(riverSlope.getX(i));widths.push(w);
   coverage.push(end*shore*fade*(1-T.MathUtils.smoothstep(w,12,56)*.28));
  }
 }
 for(let k=0;k<g.index.count;k+=6){
  const start=g.index.array[k]/2*stride;
  for(let j=0;j<steps;j++){
   const a=start+j,b=a+stride;
   index.push(a,a+1,b,a+1,b+1,b);
  }
 }
 const fitted=stripGeometry(positions,coords,grades,directions,widths,index);
 fitted.setAttribute('reachEnd',new T.Float32BufferAttribute(coverage,1));
 g.dispose();
 return fitted;
}

// Apparent ridge slopes in eight compass directions. Sample the DEM sparsely
// along each reach so the reflected skyline stays anchored to the valley.
function valleyHorizon(point,height){
 const base=height(point[0],point[1]);
 return Array.from({length:8},(_,i)=>{
  const angle=i*Math.PI/4;
  let slope=0;
  for(const distance of [90,300,750,1500,3000,5500]){
   const h=height(point[0]+Math.cos(angle)*distance,point[1]+Math.sin(angle)*distance);
   if(Number.isFinite(h)&&Number.isFinite(base))slope=Math.max(slope,(h-base)/distance);
  }
  return Math.atan(slope);
 });
}

// Bank distances are measured normal to the downstream centreline.
export function mappedChannelGeometry(river,height){
 const xyz=[],uv=[],grades=[],directions=[],widths=[],indices=[];
 const points=river.points,columns=9;
 const horizonA=[],horizonB=[],anchors=[],reachDistances=[];
 for(let row=0;row<points.length;row+=32)anchors.push(valleyHorizon(points[row],height));
 anchors.push(valleyHorizon(points.at(-1),height));
 let metres=0;
 for(let i=0;i<points.length;i++){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
  if(i)metres+=Math.hypot(p[0]-a[0],p[1]-a[1]);
  const flowX=p[4],flowZ=p[5];
  const width=p[2]+p[3],upstream=height(a[0],a[1]),downstream=height(b[0],b[1]);
  if(!Number.isFinite(upstream)||!Number.isFinite(downstream))return null;
  const grade=Math.max(0,(upstream-downstream)/len);
  const anchor=Math.floor(i/32),blend=(i%32)/Math.max(1,Math.min(32,points.length-1-anchor*32));
  const horizon=anchors[anchor].map((v,k)=>v+(anchors[anchor+1][k]-v)*blend);
  for(let j=0;j<columns;j++){
   const u=j/(columns-1),offset=u*width-p[2],x=p[0]-flowZ*offset,z=p[1]+flowX*offset;
   const ground=height(x,z);
   if(!Number.isFinite(ground))return null;
   xyz.push(x,ground+.55,z);reachDistances.push(metres);uv.push(u,metres);grades.push(grade);
   directions.push(flowX,flowZ);widths.push(width);
   horizonA.push(...horizon.slice(0,4));horizonB.push(...horizon.slice(4));
   if(i+1<points.length&&j+1<columns){
    const k=i*columns+j;indices.push(k,k+1,k+columns,k+1,k+columns+1,k+columns);
   }
  }
 }
 const g=new T.BufferGeometry();
 const endDistances=reachDistances.map(d=>Math.min(d,metres-d));
 for(const [name,values,size] of [['reachEnd',endDistances,1],['horizonA',horizonA,4],['horizonB',horizonB,4],['position',xyz,3],['uv',uv,2],['riverSlope',grades,1],['flowDirection',directions,2],['channelWidth',widths,1]]){
  g.setAttribute(name,new T.Float32BufferAttribute(values,size));
 }
 g.setIndex(indices);g.computeBoundingSphere();return g;
}

export function createRiverMaterial(sunDirection){
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
 uniforms:{time:{value:0},sunDirection:{value:sunDirection??new T.Vector3(.45,.75,.48).normalize()}},
 vertexShader:`attribute vec4 horizonA,horizonB;varying vec4 ridgeA,ridgeB;
 attribute float riverSlope,channelWidth,reachEnd;varying float vEnd;attribute vec2 flowDirection;
 varying vec2 vUv,vFlow;varying float vSlope,vWidth;varying vec3 vWorld;
 void main(){vEnd=reachEnd;ridgeA=horizonA;ridgeB=horizonB;vUv=uv;vFlow=flowDirection;vWidth=channelWidth;vSlope=riverSlope;
 vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,
 fragmentShader:`varying float vEnd;uniform float time;uniform vec3 sunDirection;
 varying vec2 vUv,vFlow;varying float vSlope,vWidth;varying vec3 vWorld;
 varying vec4 ridgeA,ridgeB;
 float hash(vec2 p){
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
  vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
             mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
 }
 float wave(float phase){return cos(phase)*(1.-smoothstep(.55,2.8,fwidth(phase)));}
 float ridge(int k){return k<4?ridgeA[k]:ridgeB[k-4];}
 void main(){
 float bank=min(vUv.x,1.-vUv.x)*vWidth;
 float across=(vUv.x-.5)*vWidth;
 vec2 bed=vec2(across,vUv.y);
 float shoal=noise(bed*vec2(.046,.022));
 float depth=smoothstep(.2,min(22.,vWidth*.46),bank+(shoal-.5)*6.);
 float speed=.6+min(vSlope*18.,1.4);
 vec2 current=vec2(across,vUv.y-time*speed);
 float meander=noise(current*vec2(.038,.018));
 vec2 thread=vec2(across*.10+meander*2.8,current.y*.027);
 float seam=noise(thread);
 float rough=smoothstep(.26,.81,seam+.12*depth);
 float warp=6.*meander+2.*noise(current*.078);
 float swell=wave(current.y*.20+across*.12+warp);
 float chop=wave(current.y*.72-across*.29+warp*2.);
 float capillary=wave(current.y*2.3+across*.95+warp*3.);
 vec2 flow=normalize(vFlow),side=vec2(-flow.y,flow.x);
 vec2 tilt=(flow*(.052*swell+.055*chop+.030*capillary)+
            side*(.049*wave(across*.24+current.y*.15+warp)-.024*chop))*mix(.35,1.5,rough);
 vec3 n=normalize(vec3(tilt.x,1.,tilt.y)),view=normalize(cameraPosition-vWorld);
 vec3 reflection=reflect(-view,n);
 float az=mod(atan(reflection.z,reflection.x)*1.273239545,8.);
 int sector=int(floor(az));
 float skyline=mix(ridge(sector),ridge((sector+1)%8),fract(az));
 float elevation=asin(clamp(reflection.y,-1.,1.));
 float skyVisible=smoothstep(skyline-.035,skyline+.035,elevation);
 vec3 sky=mix(vec3(.66,.76,.83),vec3(.22,.43,.65),smoothstep(0.,1.2,elevation));
 vec3 hillside=mix(vec3(.039,.069,.060),vec3(.13,.17,.17),smoothstep(-.3,.5,elevation));
 float fresnel=.021+.979*pow(1.-clamp(dot(view,n),0.,1.),5.);
 vec3 gravel=mix(vec3(.079,.101,.069),vec3(.20,.205,.134),shoal);
 vec3 deep=mix(vec3(.019,.075,.069),vec3(.030,.118,.112),meander);
 vec3 color=mix(mix(gravel,deep,depth),mix(hillside,sky,skyVisible),fresnel);
 vec3 halfVector=normalize(view+sunDirection);
 float gloss=mix(260.,85.,rough);
 color+=vec3(1.,.86,.63)*pow(max(dot(n,halfVector),0.),gloss)*max(sunDirection.y,0.)*1.7;
 float riffle=smoothstep(.012,.065,vSlope)*smoothstep(.52,.87,seam)*smoothstep(.36,.91,.54*chop+.46*swell);
 color=mix(color,vec3(.51,.63,.61),riffle*.55);
 // The aerial image already contains the riverbed, bars and shore vegetation.
 // At flight distance retain those features and overlay only surface light.
 float distanceToEye=length(cameraPosition-vWorld);
 float aerial=smoothstep(130.,1000.,distanceToEye);
 float edge=smoothstep(0.,clamp(vWidth*.16,1.,16.),bank);
 float ends=smoothstep(0.,clamp(vWidth*.55,5.,90.),vEnd);
 vec3 reflected=mix(hillside,sky,skyVisible);
 float surfaceLight=clamp(fresnel*.46+.07*rough,0.,.42);
 vec3 distantColor=mix(deep,reflected,.25+.15*rough);
 color=mix(color,distantColor,aerial*.86);
 float coverage=mix(mix(.32,.77,depth),.13+surfaceLight,aerial);
 float fade=1.-smoothstep(6500.,9000.,length(cameraPosition-vWorld));
 gl_FragColor=vec4(color,edge*ends*fade*coverage);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 material.defaultAttributeValues.reachEnd=[1000];
 material.defaultAttributeValues.horizonA=[0,0,0,0];
 material.defaultAttributeValues.horizonB=[0,0,0,0];
 return material;
}

export function createRivers({scene,rivers,sampleHeight,isReady,sunDirection}){
 const material=createRiverMaterial(sunDirection),root=new T.Group();root.name='MAPPED_RIVERS';scene.add(root);
 const entries=rivers.map(r=>({river:r,mesh:null,next:0}));let cursor=0;
 return {update(viewer,time){material.uniforms.time.value=time;if(!isReady()||!entries.length)return;
  // One way per frame bounds terrain sampling; revisit as DEM tiles stream in.
  const entry=entries[cursor++%entries.length],r=entry.river;
  const near=r.points.some(p=>Math.hypot(p[0]-viewer.x,p[1]-viewer.z)<9000);
  if(entry.mesh)entry.mesh.visible=near;if(!near||time<entry.next)return;entry.next=time+15;
  const geometry=r.mappedBanks?mappedChannelGeometry(r,sampleHeight):riverGeometry(r,sampleHeight);if(!geometry){entry.next=time+1;return;}
  if(entry.mesh){entry.mesh.geometry.dispose();entry.mesh.geometry=geometry}else{entry.mesh=new T.Mesh(geometry,material);entry.mesh.name=`RIVER_${r.id}`;entry.mesh.renderOrder=3;root.add(entry.mesh)}
 },dispose(){scene.remove(root);for(const e of entries)e.mesh?.geometry.dispose();material.dispose()},root};
}
