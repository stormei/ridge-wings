// Bjorli study case, 24 May 2026, 12 UTC. See docs/m28-calibration.md.
// Wind controls rotate and scale all vectors about the Bjorli reference.
export const fryaDay=Object.freeze({
 'condition-date':'2026-05-24','time-of-day':14,'wind-direction-setting':293,
 'wind-speed-setting':8,'terrain-flow-setting':'on','turbulence-setting':25
});
const rad=Math.PI/180;
const stations=[
 [62.2667,8.2,293,3.9],[62.1167,9.2833,232,6.9],[61.65,10.1167,322,3.1]
].map(([lat,lon,from,speed])=>({
 x:(lon-8.245278)*111320*Math.cos(62.235*rad),z:(62.235-lat)*111320,
 east:-speed*Math.sin(from*rad),south:speed*Math.cos(from*rad)
}));
const ramp=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function fryaWind(x,z,agl,speed,from){
 const blend=ramp((agl-10)/690);
 let east=5.948,south=-2.548;
 if(blend<1){
  let sx=0,sz=0,sum=0;
  for(const s of stations){
   const w=1/Math.max(1,(s.x-x)**2+(s.z-z)**2);
   sx+=w*s.east;sz+=w*s.south;sum+=w;
  }
  east+=(sx/sum-east)*(1-blend);
  south+=(sz/sum-south)*(1-blend);
 }
 const angle=(from-fryaDay['wind-direction-setting'])*rad;
 const factor=speed/(fryaDay['wind-speed-setting']*.514444)*(.48+.52*ramp(agl/10));
 const c=Math.cos(angle)*factor,s=Math.sin(angle)*factor;
 return {x:east*c-south*s,z:south*c+east*s};
}
