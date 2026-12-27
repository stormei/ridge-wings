// Resolve the connection between the existing wind-advected parcel field
// and stored cap water. Never write a cloud correction back into the air.
import {attachMoistColumns} from './moist-thermal.js';

// Sample three sections at equal height intervals below the nominal base.
// A fresh reading lives for 5–8 seconds or 45 m of core movement.
export const connectedProfile={depths:[400,800,1200],refresh:5};
const unit=x=>Math.min(1,Math.max(0,x));
const smooth=x=>x*x*(3-2*x);
const relax=(old,target,dt,tau)=>old+(target-old)*-Math.expm1(-dt/tau);

export function createThermalContinuity(){
 let history=new Map(),lastAir,lastModel,lastTime=-Infinity;
 return (caps,air,level,time,model)=>{
  const wet=attachMoistColumns(caps,air,level,model);
  const dt=time-lastTime;
  // The cap already stores long-term memory. Discard short-term estimates
  // after a discontinuity or loss of the site, including on a new flight.
  const continuous=air===lastAir&&model===lastModel&&dt>=0&&dt<=10;
  const next=new Map();
  for(const s of wet){
   const c=s.moistColumn;
   if(!c||!s.feeder)continue;
   const previous=continuous&&history.get(s.id);
   const old=previous&&Math.abs(previous.base-c.base)<100?previous:null;
   // Sections run from the condensation level down. A large lower
   // pulse cannot supply water through an intervening layer of sink.
   // Keep weak, isolated arrivals visible as residual moisture.
   let incoming=0,weight=0,connected=1,lastY=c.base;
   const upper=c.sections[0];
   for(const p of c.sections){
    const rise=smooth(unit((p.lift-.1)/2.6));
    const clearance=p.clearance;
    const gap=c.base-p.y;
    const bridge=smooth(unit((lastY-p.y-400)/300));
    connected*=1-bridge;
    connected=Math.min(connected,1-clearance*(1-rise));
    const w=clearance*400/gap;
    incoming+=w*connected*rise;
    weight+=w;
    lastY=p.y;
   }
   const flux=weight?Math.sqrt(incoming/weight):0;
   const supply=unit(s.cloudSupply/.55);
   const target=supply*flux*(1-.8*c.drying);
   // Filter over the staggered 5–8 second probe refresh, not draw frames.
   // Lose definition faster than a new pulse builds a sustained base.
   c.feed=old?relax(old.feed,target,dt,target>old.feed?20:12):target;
   // Keep the original reservoir drying rate. Weak net lift alone
   // can mean a passing return flow, even with condensate arriving.
   // Trace back along the actual incoming stream by at most one core
   // radius vertically. Bound the lip within the cloud in strong shear.
   const x=s.cloudX??s.x,z=s.cloudZ??s.z;
   if(upper&&c.base-upper.y<700){
    const lean=Math.min(.5,c.radius/(c.base-upper.y))*c.feed;
    const dx=c.x-x+lean*(upper.x-c.x),dz=c.z-z+lean*(upper.z-c.z);
    const k=Math.min(1,s.cloudRadius*.4/Math.max(1,Math.hypot(dx,dz)));
    c.x=x+k*dx;
    c.z=z+k*dz;
   }
   // Use the same lip for the 2D weather patch and 3D volume. Keep
   // native crown shape, drift and evaporation in the parcel reservoir.
   s.feeder.dx=c.x-x;
   s.feeder.dz=c.z-z;
   s.feeder.support=c.feed;
   next.set(s.id,{base:c.base,feed:c.feed});
  }
  history=next;
  lastTime=time;lastAir=air;lastModel=model;
  return wet;
 };
}
