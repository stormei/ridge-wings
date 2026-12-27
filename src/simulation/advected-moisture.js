// M65. A diagnostic ascent through the current atmosphere. The frozen
// air solver owns the packets, their trajectories and the cap reservoir.
import {interpolateLayer,resolveProfile} from '../atmosphere/atmosphere-profile.js';
import {fryaWind} from '../atmosphere/frya-day.js';
import {arrive,cloudPath} from './thermal-trajectory.js';
import {saturated} from './moist-thermal.js';

const unit=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=unit(x);return x*x*(3-2*x)};
const mix=(a,b,f)=>a+(b-a)*f;

// A single reference vector for the repeating background, at the airport
// column. Local caps still follow the actual terrain-relative packet wind.
export function referenceWind(model,base,from,speed){
 const p=resolveProfile(model);
 if(model==='frya')return fryaWind(0,0,base,speed,from);
 const layer=model==='legacy'?0:smooth(base/1800);
 const bearing=(from+180+(p.veer??0)*layer)*Math.PI/180;
 const v=speed*mix(1,p.upperWind??1,layer)*mix(.42,1,smooth(base/220));
 let x=v*Math.sin(bearing),z=-v*Math.cos(bearing);
 if(p.windLayers?.length){
  const ref=p.windReference??p.windLayers[0];
  const a=(from+180)*Math.PI/180;
  x=speed*Math.sin(a)+interpolateLayer(p.windLayers,base,'x')-ref.x;
  z=-speed*Math.cos(a)+interpolateLayer(p.windLayers,base,'z')-ref.z;
 }
 return {x,z};
}

// kg/kg, degrees Celsius, Pa and metres above the airport datum.
// Mix total water and sensible heat. Solve for phase change with latent
// heat under the same pressure. Negative change evaporates stored liquid.
export function moistStep(air,dz,ambient,humidity,pressure,entrainment){
 const f=-Math.expm1(-entrainment*dz);
 const water=mix(air.water,humidity,f);
 const carried=air.liquid*(1-f);
 const dry=mix(air.temperature-.0098*dz,ambient,f);
 const heat=2488;
 let liquid=0;
 if(water>saturated(dry-heat*carried,pressure)){
  liquid=carried;
  for(let i=0;i<3;i++){
   const t=dry+heat*(liquid-carried);
   const qs=saturated(t,pressure);
   const slope=qs*(1+.378*qs/.622)*4283.77/(t+243.5)**2;
   liquid+=((water-qs)-liquid)/(1+heat*slope);
  }
  liquid=Math.max(0,Math.min(water,liquid));
 }
 return {temperature:dry+heat*(liquid-carried),water,liquid,pressure};
}

export function ascend(s,p,transport,mixedLayer=false){
 const env=(y,key,fallback)=>p.sounding?.length?interpolateLayer(p.sounding,y,key)??fallback:fallback;
 // In a convective preset the air on a slope belongs to the mixed
 // layer. Lifting the free-air profile from each hillside separately
 // makes identical air systematically warmer over higher ground.
 const mixed=mixedLayer&&!p.sounding?.length;
 const temperature=y=>mixed&&y<=s.base?p.temperature-.0098*y:
  env(y,'temperature',p.temperature-y*p.lapse);
 const pressure=y=>(p.pressureHpa??1013.25)*100*Math.exp(((p.surfaceOffset??0)-y)/8200);
 const mixedWater=mixed?saturated(Math.min(p.temperature,p.dewPoint),pressure(0)):0;
 const humidity=y=>mixed&&y<=s.base?mixedWater:
  saturated(Math.min(temperature(y),env(y,'dewPoint',p.dewPoint-.002*y)),pressure(y));
 let y=s.ground;
 // Only part of the surface anomaly survives the initial mixing.
 const heat=unit(s.storedHeat??0);
 let state={temperature:temperature(y)+.18*p.excess*heat,water:humidity(y),liquid:0,pressure:pressure(y)};
 const profile=[{...state,y}];
 const entrainment=.00018+.00022*(1-heat);
 // Include the solver's cap height exactly. Allow the mixed parcel
 // to remain unsaturated there, or to have condensed earlier.
 const stops=transport?[s.base-1200,s.base-800,s.base-400,s.base,s.cloudTop]:[s.base,s.cloudTop];
 for(const end of stops){
  if(end<=y)continue;
  // At each observed section take the parcel which has completed the
  // transit, then apply cooling and entrainment over that same interval.
  if(transport&&y>s.ground&&end<=s.base&&Math.abs(end-y-400)<1e-6)
   state=transport.cross(1+Math.round((s.base-end)/400),state);
  while(y<end){
   const dz=Math.min(125,end-y);
   y+=dz;
   state=moistStep(state,dz,temperature(y),humidity(y),pressure(y),entrainment);
   profile.push({...state,y});
  }
 }
 return profile;
}

// Source queries cover ±3 ground cells. Batch the selected sites by
// their launch cells, independent of where the observer is standing.
function sectionsFor(sites,air,base,previous,time){
 // Stagger the cross sections. A fresh site, jump or change of layer
 // needs the whole trace immediately. Never interpolate across a gap.
 const levels=[0,400,800,1200,-400,-800].map((d,i)=>{
  const tick=Math.floor((time+i*.5)/3);
  const old=previous?.[i];
  if(old?.tick===tick&&sites.every(s=>old.ids.has(s.id)))return old;
  return {y:base-d,tick,ids:new Set(sites.map(s=>s.id)),cores:new Map()};
 });
 const refresh=levels.filter((l,i)=>l!==previous?.[i]);
 if(!refresh.length)return levels;
 const cell=1300;
 const pending=sites.map(s=>({x:Math.floor(s.sourceX/cell),z:Math.floor(s.sourceZ/cell),ground:s.ground}));
 while(pending.length){
  const first=pending[0];
  let left=first.x,back=first.z;
  for(const site of pending){
   left=Math.min(left,site.x);back=Math.min(back,site.z);
  }
  const cx=Math.max(first.x-3,left+3),cz=Math.max(first.z-3,back+3);
  let ground=Infinity;
  for(let i=pending.length-1;i>=0;i--){
   const site=pending[i];
   if(Math.abs(site.x-cx)>3||Math.abs(site.z-cz)>3)continue;
   ground=Math.min(ground,site.ground);
   pending.splice(i,1);
  }
  for(const l of refresh){
   if(l.y<=ground)continue;
   for(const c of air.sources({x:cx*cell,y:l.y,z:cz*cell},false))l.cores.set(c.id,c);
  }
 }
 return levels;
}

// Strong individual packets can be cancelled by neighbouring return
// flow. Measure net air on the incoming side of each cap. Reuse only
// within the same parcel interval, with staggered expiry by source.
export function createAdvectedColumns(transportModel){
 let previous=new Map(),layers=new Map(),lastTime,lastAir,lastProfile;
 return (caps,air,focus,time,model)=>{
  const p=resolveProfile(model);
  if(time<lastTime||time-lastTime>10||lastAir!==air||lastProfile!==p){
   previous.clear();layers.clear();
  }
  const next=new Map(),nextLayers=new Map();
  const terrain=air.airSurface?.();
  const groups=new Map(),result=caps.slice();
  for(let i=0;i<caps.length;i++){
   const s=caps[i];
   if(!s.id||!Number.isFinite(s.cloudSupply)||!(s.cloud>.015&&s.cloudTop>s.base&&s.base>=s.ground)||
      !Number.isFinite(s.sourceX)||!Number.isFinite(s.sourceZ))continue;
   const distance=Math.hypot(s.cloudX-focus.x,s.cloudZ-focus.z);
   if(!(distance<3800))continue;
   const base=model==='imported'||s.base===s.ground?Math.round(s.base/250)*250:s.base;
   if(!groups.has(base))groups.set(base,[]);
   groups.get(base).push({s,i,distance});
  }
  for(const [base,group] of groups){
   const levels=sectionsFor(group.map(g=>g.s),air,base,layers.get(base),time);
   nextLayers.set(base,levels);
   for(const {s,i,distance} of group){
    const last=previous.get(s.id);
    const old=last&&Math.abs(s.base-last.base)<100&&last.ground===s.ground&&
     last.sourceX===s.sourceX&&last.sourceZ===s.sourceZ?last:null;
    const dt=old?time-lastTime:0;
    const trace=levels.map((l,k)=>{
     const core=l.cores.get(s.id);
     if(!core||l.y<=s.ground||core.top<l.y)return null;
     const local=terrain?terrain.frame.toSceneY(terrain.atmosphereMsl(core.x,core.z)):s.ground;
     if(!Number.isFinite(local)||l.y<=local+10)return null;
     const clearance=smooth((l.y-s.ground)/180);
     const fraction=(l.y-s.ground)/Math.max(1,core.top-s.ground);
     const rise=smooth((core.strength-.3)/3.4)*(1-smooth((fraction-.86)/.13));
     const prev=old?.trace[k];
     const blend=prev?-Math.expm1(-dt/3):1;
     return {y:l.y,x:mix(prev?.x??core.x,core.x,blend),z:mix(prev?.z??core.z,core.z,blend),
      lift:core.strength,radius:core.radius,clearance,rise:mix(1,rise,clearance)};
    });
    const transport=transportModel?.(trace,air,time,dt,old?.transport);
    const profile=ascend(s,p,transport,transport&&(model==='strong'||model==='fair'));
    const atBase=profile.find(v=>v.y===s.base);
    const cap=trace[0],stem=transport&&s.base-s.ground<=400?cap:trace[1];
    let sample=old?.sample,net=0;
    if(cap&&stem&&s.cloudSupply>0){
     if(!sample||time>=sample.until||sample.y!==stem.y||Math.hypot(stem.x-sample.x,stem.z-sample.z)>45){
      const until=time+5+Math.abs((s.sourceX*.013+s.sourceZ*.017)%3);
      const lift=air.thermal({x:stem.x,y:stem.y,z:stem.z},false);
      sample={x:stem.x,z:stem.z,y:stem.y,lift,until};
     }
     net=smooth((sample.lift-.1)/1.8);
    }
    const segments=old?.segments??[];
    const influx=transport?Math.min(transport.influx,cap?.rise??0):arrive(segments,trace,dt,s.ground);
    // Delay the visible patch until the ascent has actually condensed.
    // Match the half-opacity point of the 3D liquid extinction curve.
    let onset=Infinity,peak=0;
    const threshold=Math.LN2/16000;
    for(let j=1;j<profile.length;j++){
     const v=profile[j],a=profile[j-1];
     peak=Math.max(peak,v.liquid);
     if(v.liquid>=threshold&&onset===Infinity)
      onset=Math.max(0,mix(a.y,v.y,(threshold-a.liquid)/(v.liquid-a.liquid))-s.base);
    }
    const wet=smooth(peak/.00022);
    const drying=unit((s.cloud-s.cloudSupply)/.18);
    const target=net*wet*unit(s.cloudSupply/.55)*influx*(1-.8*drying);
    const feed=old?mix(old.feed,target,-Math.expm1(-dt/(target>old.feed?20:12))):target;
    // The native map also contains a residual crown. Limit the site's
    // contribution to both inputs by the same condensate history.
    let condensed=1;
    if(transport){
     const fraction=wet*unit(net*influx/.25);
     const initial=Math.max(wet*drying,fraction);
     const last=old?.condensed??initial;
     condensed=mix(last,fraction,-Math.expm1(-dt/(fraction>last?45:150)));
    }
    const c={...atBase,profile,onset,wet,sections:trace.slice(0,4).filter(Boolean),feed,drying,stored:unit(s.cloud/.55)*condensed,
     x:s.cloudX,z:s.cloudZ,base:s.base,top:s.cloudTop,radius:s.radius};
    if(transport){
     if(transport.arrival&&cap&&stem){
      // Fresh condensate occupies the inflow side of the core. Use
      // the last measured bend, bounded by the width of the shelf.
      const {x,z,match}=transport.arrival;
      const lean=Math.min(.5,cap.radius/400)*match*unit(feed/.5);
      const dx=mix(x,stem.x,lean)-c.x,dz=mix(z,stem.z,lean)-c.z;
      const follow=smooth(feed/.4)*Math.min(1,.5*s.cloudRadius/Math.max(1,Math.hypot(dx,dz)));
      c.x+=dx*follow;c.z+=dz*follow;c.radius=cap.radius;
     }
     // Smooth the offset in the frame of the drifting reservoir.
     // A missed section releases the offset instead of snapping back.
     if(old){
      const blend=-Math.expm1(-dt/6);
      c.x=mix(s.cloudX+old.dx,c.x,blend);
      c.z=mix(s.cloudZ+old.dz,c.z,blend);
     }
    }else if(cap){
     const lean=stem?Math.min(.5,cap.radius/400)*feed:0;
     const dx=cap.x-c.x+lean*((stem?.x??cap.x)-cap.x);
     const dz=cap.z-c.z+lean*((stem?.z??cap.z)-cap.z);
     const follow=unit(cap.lift/2)*Math.min(1,.55*s.cloudRadius/Math.max(1,Math.hypot(dx,dz)));
     c.x+=dx*follow;c.z+=dz*follow;c.radius=cap.radius;
    }
    c.path=cloudPath(c,s,trace,old?.water,dt);
    next.set(s.id,{feed,segments,sample,trace,transport:transport?.history,condensed,dx:c.x-s.cloudX,dz:c.z-s.cloudZ,
     water:c.path.water,base:s.base,ground:s.ground,
     sourceX:s.sourceX,sourceZ:s.sourceZ});
    const weight=smooth((3800-distance)/1200)*smooth((s.cloud-.015)/.2);
    result[i]={...s,moistColumn:c,feeder:{weight,support:feed,dx:c.x-s.cloudX,dz:c.z-s.cloudZ,radius:c.radius}};
    if(transport){
     result[i].cloud=s.cloud*mix(1,condensed,weight);
     result[i].cloudSupply=mix(s.cloudSupply,.55*feed,weight);
    }
   }
  }
  previous=next;layers=nextLayers;lastTime=time;lastAir=air;lastProfile=p;
  return result;
 };
}
