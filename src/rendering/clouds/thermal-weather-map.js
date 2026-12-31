import {cloudGrowth} from '../../simulation/thermal-trajectory.js';
import {frontValue} from '../../atmosphere/weather-grid.js';

// The Takram weather sampler repeats a 512² tile every ~90 km. Work on
// its original lattice, never a camera grid. Even the 45 km eye march
// cannot see a second copy of the 9 km neighbourhood.
const side=512,mask=side-1,earth=6360000;
const texelsPerMetre=side*50*Math.SQRT2/earth;
const index=(x,y)=>4*((x&mask)+side*(y&mask));
const unit=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=unit(x);return x*x*(3-2*x);};

// Takram measures height radially. The simulator measures it vertically
// above the airport datum. Use the conjugate for small chart distances.
export function cloudShellOffset(x,z,msl){
 const r=earth+msl,d2=x*x+z*z;
 return d2/(Math.sqrt(r*r+d2)+r);
}

// Match the wind backtrace and weatherUV(airPoint) in clouds-wgsl.js.
// x points east, z south. Coordinates are relative to texel centres.
export function weatherTexel(x,z,msl,wind){
 // Backtrace in metres before projecting to the Takram cube face.
 x-=wind.x;z-=wind.y;
 const inv=1/Math.hypot(x,z,earth+msl),a=-x*inv,b=z*inv;
 const k=1.5+a*a-b*b;
 const u=a*Math.sqrt(6/(k+Math.sqrt(k*k-6*a*a)));
 const v=b*Math.sqrt(6/(3-u*u));
 return [50*u*side-.5,50*v*side-.5];
}

// Locate examples of native weather at local maxima. Transport these
// neighbourhoods intact, including their asymmetric holes and shoulders.
// The two native low channels usually peak at different positions.
function maxima(data,channel){
 const peaks=[];
 for(let y=1;y<side-1;y++)for(let x=1;x<side-1;x++){
  const i=index(x,y)+channel,v=data[i];
  if(v>214&&v>=data[i-4]&&v>data[i+4]&&v>=data[i-4*side]&&v>data[i+4*side])peaks.push(i);
 }
 // Prefer a local high point that dominates its shoulders, so a
 // peripheral bump in a patch is less likely to outshine its feeder.
 const dominant=peaks.filter(i=>{
  if(data[i]<235)return false;
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
   if(data[index((i>>2)+dx,(i>>11)+dy)+channel]>data[i])return false;
  }
  return true;
 });
 return dominant.length?dominant:peaks;
}

// Resolve each height in the same moving air mass, independent of the
// aircraft altitude. Use nearby plumes to estimate the common wind drift.
// The deviation from that drift locates the incoming side of a broad cap.
const depths=[500,850,1200];
function feederLayer(air,level,gap){
 const y=level.y-gap,cores=new Map();
 let east=0,south=0,mass=0;
 for(const c of air.sources({x:level.x,y,z:level.z},false)){
  cores.set(c.id,c);
  if(!(c.cloudSupply>0&&c.base>y&&y>c.ground))continue;
  const w=smooth((3800-Math.hypot(c.sourceX-level.x,c.sourceZ-level.z))/1200)*
   smooth(c.cloudSupply/.5)*smooth(c.strength/3)*smooth((y-c.ground)/180);
  east+=(c.x-c.cloudX)*w;
  south+=(c.z-c.cloudZ)*w;
  mass+=w;
 }
 return {cores,y,east:east/(mass||1),south:south/(mass||1),confidence:smooth(mass/4)};
}

// Spread probes over a few seconds of the 10 s parcel cycle.
// Discard a reading when its core moves or its height changes.
export function createFeederSampler(collectSections=false,{depths:profile=depths,refresh=3}={}){
 let previous=new Map(),lastTime=-Infinity,lastAir,lastImported;
 const slices=[];
 return (caps,air,level,time,imported=false)=>{
  if(time<lastTime||air!==lastAir||imported!==lastImported){
   previous.clear();
   slices.length=0;
  }
  lastTime=time;lastAir=air;lastImported=imported;
  // Regional wind and sounding interpolation makes imported sections
  // expensive. Refresh one height each second, always using current
  // cap positions. Rebuild immediately after a jump or a layer change.
  function section(gap,i){
   const tick=Math.floor((time+i)/profile.length);
   const hit=slices[i];
   if(hit&&tick===hit.tick&&hit.layer.y===level.y-gap&&
    (hit.x-level.x)**2+(hit.z-level.z)**2<120**2)return hit.layer;
   const layer=feederLayer(air,level,gap);
   slices[i]={layer,tick,x:level.x,z:level.z};
   return layer;
  }
  const next=new Map();
  function measure(c,y,depthIndex){
   const key=c.id+'/'+depthIndex,hit=previous.get(key);
   if(hit&&hit.y===y&&time<hit.until&&(hit.x-c.x)**2+(hit.z-c.z)**2<45**2){
    next.set(key,hit);
    return hit.lift;
   }
   const lift=air.thermal({x:c.x,y,z:c.z},false);
   const phase=(c.sourceX*.013+c.sourceZ*.017+depthIndex*2);
   // A connected column is filtered over a longer time than one
   // probe. Stagger the readings within a single 10 s parcel step.
   const until=time+refresh+Math.abs(phase%3);
   next.set(key,{x:c.x,y,z:c.z,lift,until});
   return lift;
  }
  const result=withThermalFeeders(caps,air,level,measure,imported?section:null,collectSections,profile);
  previous=next;
  return result;
 };
}

export function withThermalFeeders(caps,air,level,measure,importedSection,collectSections=false,profile=depths){
 let layers;
 const terrain=air.airSurface?.();
 return caps.map(s=>{
  if(!s.id||!(s.cloudSupply>0&&s.cloudTop>s.base))return s;
  // Imported fronts can have a strong supply even under clear sky.
  // Match the map's visibility cutoff before probing the sounding.
  if(importedSection&&s.cloud<=.015)return s;
  // The search covers three 1300 m cells, indexed by ground trigger.
  // Fade before the boundary and ignore levels below local terrain.
  const range=Math.hypot(s.sourceX-level.x,s.sourceZ-level.z);
  const weight=smooth((3800-range)/1200)*smooth(s.cloudSupply/.4)*smooth((500-Math.abs(level.y-s.base))/300);
  if(!(weight>0))return s;
  layers??=profile.map(importedSection??(gap=>feederLayer(air,level,gap)));
  const sections=collectSections?[]:null;
  let mass=0,total=0,peak=0,dx=0,dz=0,radius=0;
  for(let i=0;i<layers.length;i++){
   const layer=layers[i];
   const gap=s.base-layer.y;
   // A parcel can drift into a mountainside. Use the atmosphere's
   // relief at both ends, never the current render or contact LOD.
   const c=layer.cores.get(s.id);
   let ground=s.ground;
   if(c&&terrain){
    const local=terrain.frame.toSceneY(terrain.atmosphereMsl(c.x,c.z));
    if(!Number.isFinite(local))continue;
    ground=Math.max(ground,local);
   }
   const valid=smooth((layer.y-ground)/180)*smooth((gap-150)/250)*smooth((1550-gap)/250);
   if(!(valid>0))continue;
   mass+=valid;
   if(!c||c.strength<=.25)continue;
   const lift=measure?measure(c,layer.y,i):air.thermal({x:c.x,y:layer.y,z:c.z},false);
   if(sections)sections.push({y:layer.y,x:c.x,z:c.z,radius:c.radius,lift,clearance:valid});
   const power=smooth((lift-.1)/2.6)*smooth((c.strength-.25)/1.85);
   const w=valid*power;
   total+=w;
   peak=Math.max(peak,w);
   const ex=c.x-(s.cloudX??s.x),ez=c.z-(s.cloudZ??s.z);
   const tilt=Math.hypot(ex,ez)/gap;
   const lip=(20+40*smooth((tilt-1.5)/.9))/gap;
   dx+=w*(ex*lip+layer.confidence*(ex-layer.east));
   dz+=w*(ez*lip+layer.confidence*(ez-layer.south));
   radius+=w*c.radius;
  }
  if(!mass)return s;
  // Prefer sustained lift through the column but keep a strong
  // single pulse legible. Cap displacement so the shelf stays attached.
  const support=.55*total/mass+.45*peak;
  const scale=Math.min(1/(total||1),Math.min(190,.32*s.cloudRadius)/Math.max(1,Math.hypot(dx,dz)));
  const feeder={weight:weight*unit(mass),support,dx:dx*scale,dz:dz*scale,radius:radius/(total||1)};
  if(sections)feeder.sections=sections;
  return {...s,feeder};
 });
}

export function createThermalWeatherMap(weather){
 const {width,height,data:native}=weather;
 if(width!==side||height!==side||native.length!==4*side*side)throw Error('Expected 512-square RGBA weather');
 const patches=[maxima(native,0),maxima(native,1)];
 const data=native.slice(),byteMask=data.length-1;
 // Keep the moisture around a cap local. A native peak without a feed
 // used to be just as persuasive as the cloud receiving rising air.
 // Thin this background gradually over about one thermal spacing on
 // either side. Use the largest reduction, never multiply neighbours.
 const caps=[];
 function thinBackground(cap){
  const {u,v,weight,water,radius,drying}=cap;
  // Native peaks now travel with a feeder for longer. Blend out competing
  // background peaks across four extra texels where the column was sampled.
  const reach=7+radius+4*(cap.s.feeder?.weight??0),inv=1/(reach*reach);
  const amount=weight*water;
  // Don't let a coincident native shelf fill in a dissolving base.
  const shallow=.50+.12*drying;
  // A high native G peak can cast a second apparent cloud base even
  // with no R underneath. Reserve the dense part of both low decks
  // for registered caps. Rebuild their sheared crowns after this pass.
  const deep=.52;
  for(let j=Math.ceil(v-reach);j<=v+reach;j++){
   const z2=(j-v)*(j-v);
   const span=Math.sqrt(Math.max(0,reach*reach-z2));
   const row=(j&mask)*side;
   for(let i=Math.ceil(u-span),end=Math.floor(u+span);i<=end;i++){
    const k=((i&mask)+row)*4;
    const r=native[k],g=native[k+1];
    if(!(r|g))continue;
    const r2=((i-u)*(i-u)+z2)*inv;

    const fade=amount*smooth((1-r2)*1.8);
    data[k]=Math.min(data[k],(r*(1-shallow*fade)+.5)|0);
    data[k+1]=Math.min(data[k+1],(g*(1-deep*fade)+.5)|0);
   }
  }
 }
 let active=false;
 function update(sources,focus,depth,datum,wind,cover,fronts){
  if(active)data.set(native);
  let count=0;
  // Keep stratiform overcast and clear weather under regional control.
  for(const s of sources){
   if(!(s.cloud>.015&&s.cloudTop>s.base&&s.cloudRadius>0)||!Number.isFinite(s.cloudSupply))continue;
   const x=s.cloudX??s.x,z=s.cloudZ??s.z;
   const low=fronts?frontValue(fronts,x,z,'low'):cover;
   const column=fronts?frontValue(fronts,x,z,'depth'):depth;
   if(!(column>0))continue;
   const coupling=smooth(low/.14)*(1-smooth((low-.53)/.34));
   const weight=coupling*smooth((9000-Math.hypot(x-focus.x,z-focus.z))/2600);
   if(!(weight>0))continue;
   const water=smooth((s.cloud-.015)/.38),feed=smooth((s.cloudSupply-.12)/.56);
   // Parcel supply leads stored condensate. Undo the low-cover multiplier
   // used in cloudSources before comparing the two. The interpolated
   // parcel values give a continuous cue even after a camera jump.
   const balance=s.cloudSupply-s.cloud/smooth(low/.12);
   const rising=smooth((balance-.015)/.11)*feed;
   const drying=smooth((-balance-.025)/.20);
   const depthFraction=unit((s.cloudTop-s.base)/column);
   // A fresh feed connects the lower shelf first. When the supply
   // drops, erosion opens the shelf while sheared moisture remains
   // higher up. Let the native volume carve out the remaining wisps.
   const support=.32+.68*feed;
   const continuity=s.feeder?1+s.feeder.weight*(.48*s.feeder.support-.32):1;
   let base=unit(continuity*water*(support+Math.max(0,.85-support)*rising)*(1-.64*drying));
   // The upper layer loses its remaining definition as the supply
   // runs out. Keep its patch and shear stable throughout.
   const residual=smooth((s.cloud-.20)/.35)*(.59+.20*smooth(s.cloudSupply/.38));
   const remnant=Math.max(support,residual);
   let crown=water*remnant*smooth((depthFraction-.16+.09*rising)/.48);
   // Place the two native patches along the same rising trajectory as
   // the volume. Preserve residual cloud aloft after the feed shuts off.
   let foot,head;
   const m=s.moistColumn;
   if(m?.path){
    const d=m.top-m.base;
    const onset=Math.min(m.onset,d);
    foot=cloudGrowth(m,s,Math.max(.06*d,onset));
    head=cloudGrowth(m,s,Math.max(.7*d,onset));
    const f=s.feeder.weight;
    base+=f*(water*m.wet*unit(.15+1.05*foot.water)*(1-.64*drying)-base);
    crown*=1-f*.42*(1-head.water);
   }
   if(weight*Math.max(base,crown)<.001)continue;
   const [u,v]=weatherTexel(x,z,datum+s.base,wind);
   const radius=Math.min(7,Math.max(2,s.cloudRadius*texelsPerMetre));
   const cap=caps[count++]??={};
   Object.assign(cap,{s,x,z,u,v,weight,water,base,crown,drying,radius,foot,head});
   thinBackground(cap);
  }
  // Restore the native patch only where the current cloud supports it.
  // Finish all thinning first so source order cannot erase a nearby core.
  for(let n=0;n<count;n++){
   const {s,x,z,weight,base,crown,radius:width,foot,head}=caps[n];
   const seed=s.cloudLobe??.5;
   const angle=s.cloudAngle??0,ca=Math.cos(angle),sa=Math.sin(angle);
   const aspect=Math.min(1.9,Math.max(1,s.cloudAspect??1));
   // Outside the sampled field retain the small ground-to-cap tilt.
   const upX=(s.sourceX??x)-x,upZ=(s.sourceZ??z)-z;
   const lead=Math.min(.035,Math.min(.5/texelsPerMetre,.14*s.cloudRadius)/Math.max(1,Math.hypot(upX,upZ)));
   let lipX=upX*lead,lipZ=upZ*lead,shelfWidth=width;
   const f=s.feeder;
   if(f?.support>0){
    lipX+=(f.dx-lipX)*f.weight*f.support;
    lipZ+=(f.dz-lipZ)*f.weight*f.support;
    // Moisture spreads across the cap. Keep the dense part of the
    // shelf near the narrower column that feeds it.
    if(f.radius>0){
     const feederWidth=Math.max(2.3,2.5*f.radius*texelsPerMetre);
     shelfWidth-=f.weight*f.support*Math.max(0,width-feederWidth);
    }
   }
   for(let c=0;c<2;c++){
    const peaks=patches[c];
    const strength=weight*(c?crown:base);
    if(!peaks.length||strength<.5/255)continue;
    const peak=peaks[Math.floor(seed*peaks.length)%peaks.length];
    const lean=c ? .7 : .06;
    const point=c?head:foot;
    let px=x+(c?0:lipX)+lean*(s.cloudShear?.x??0);
    let pz=z+(c?0:lipZ)+lean*(s.cloudShear?.z??0);
    if(point){
     px+=f.weight*(point.x-px);
     pz+=f.weight*(point.z-pz);
    }
    const [cx,cy]=weatherTexel(px,pz,
     datum+s.base+lean*(s.cloudTop-s.base),wind);
    const radius=c ? width*.84 : shelfWidth;
    // Enclose the rotated ellipse tightly. Skip the four texture
    // reads when even fully saturated water cannot win the blend.
    const reach=radius*1.6,scale=(c?5:3)/radius;
    const rx=reach*Math.sqrt(aspect*aspect*ca*ca+sa*sa),ry=reach*Math.sqrt(aspect*aspect*sa*sa+ca*ca);
    for(let j=Math.ceil(cy-ry);j<=cy+ry;j++)for(let i=Math.ceil(cx-rx);i<=cx+rx;i++){
     const dx=cx-i,dz=j-cy;
     const along=(dx*ca+dz*sa)/aspect,across=dz*ca-dx*sa;
     const r2=(along*along+across*across)/(radius*radius);
     if(r2>=2.56)continue;
     const k=index(i,j)+c;
     const blend=strength*smooth((2.56-r2)/2)*(1-.22*smooth(r2));
     if(blend*255<data[k]+.5)continue;
     const u=along*scale,v=across*scale,ix=Math.floor(u),iy=Math.floor(v);
     const tx=u-ix,ty=v-iy;
     const p=index((peak>>2)+ix,(peak>>11)+iy);
     const q=index((peak>>2)+ix+1,(peak>>11)+iy);
     const a=native[p+c]*(1-tx)+native[q+c]*tx;
     const b=native[(p+4*side+c)&byteMask]*(1-tx)+native[(q+4*side+c)&byteMask]*tx;
     const value=a+(b-a)*ty;
     // Bilinear resampling can leave a sharp native peak between four
     // texels. Restore its centre only on the shallow, supply-scaled shelf.
     const core=c?0:unit(1-(dx*dx+dz*dz)*.36);
     const moisture=value+(255-value)*core*core;
     data[k]=Math.max(data[k],(blend*moisture+.5)|0);
    }
   }
  }
  caps.length=count;
  const dirty=active||count>0;
  active=count>0;
  return {count,dirty};
 }
 return {data,update};
}
