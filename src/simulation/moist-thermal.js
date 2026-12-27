// A sparse view of the flight model's advected thermal sites. Heights use
// the same airport datum as air.sources(). Water is kg/kg of moist air.
// Diagnose saturation at the model's own condensation level so weather
// profiles, including imported soundings, keep their existing cloud base.
import {interpolateLayer,resolveProfile} from '../atmosphere/atmosphere-profile.js';

const unit=x=>Math.max(0,Math.min(1,x));
const smooth=t=>t*t*(3-2*t);
export function saturated(celsius,pa){
 const e=611.2*Math.exp(17.67*celsius/(celsius+243.5));
 return .622*e/(pa-.378*e);
}

export function parcelWater(column,y){
 if(column.profile){
  const levels=column.profile;
  let i=1;
  while(i<levels.length-1&&levels[i].y<y)i++;
  const a=levels[i-1],b=levels[i],f=unit((y-a.y)/(b.y-a.y));
  const liquid=a.liquid+(b.liquid-a.liquid)*f;
  return {temperature:a.temperature+(b.temperature-a.temperature)*f,
   vapour:a.water+(b.water-a.water)*f-liquid,liquid};
 }
 const dz=y-column.base;
 const temperature=column.temperature-dz*(dz<0?.0098:.0065);
 const pressure=column.pressure*Math.exp(-dz/8200);
 const capacity=saturated(temperature,pressure);
 const liquid=dz>0?Math.max(0,column.water-capacity):0;
 return {temperature,vapour:column.water-liquid,liquid};
}

// Use the actual parcel cross-section at condensation, which can move
// ahead of the slower cloud-water reservoir. Never advance the air clock.
export function attachMoistColumns(caps,air,level,model){
 const profile=resolveProfile(model);
 let arriving;
 for(let i=0;i<caps.length;i++){
  const s=caps[i];
  const feeder=s.feeder;
  if(!(s.cloud>.015&&s.cloudTop>s.base))continue;
  // Feeder sampling stops at zero supply. Keep following stored water
  // through that crossing so a dying cap cannot regain a native shelf.
  // Limit this to known thermal sites, excluding regional/ridge layers.
  const range=unit((3800-Math.hypot((s.sourceX??s.x)-level.x,(s.sourceZ??s.z)-level.z))/1200);
  const match=unit((500-Math.abs(level.y-s.base))/300);
  const drying=s.id&&Number.isFinite(s.cloudSupply)
   ?smooth(range)*smooth(match)*unit((s.cloud-.015)/.24)*unit((s.cloud-s.cloudSupply)/.18):0;
  if(!feeder?.sections&&!(drying>0))continue;
  if(feeder?.sections&&!arriving)arriving=new Map(air.sources(level,false).map(c=>[c.id,c]));
  const current=feeder?.sections&&arriving.get(s.id);
  const temperature=(profile.sounding?.length>1?interpolateLayer(profile.sounding,s.base,'temperature'):null)
    ??profile.temperature-profile.lapse*s.base;
  const pressure=(profile.pressureHpa??1013.25)*100*Math.exp(((profile.surfaceOffset??0)-s.base)/8200);
  const column={base:s.base,top:s.cloudTop,temperature,pressure,water:saturated(temperature,pressure),
   sections:feeder?.sections??[],drying};
  let flux=0,area=0;
  for(const section of column.sections){
   const state=parcelWater(column,section.y);
   Object.assign(section,state);
   // Approximate the incoming water flux using the net updraft over
   // each core. The sections sample one plume, so average over area.
   const a=section.radius**2*section.clearance;
   flux+=a*Math.max(0,section.lift)*state.vapour;
   area+=a;
  }
  const incoming=area?unit(flux/(area*column.water*3)):0;
  const supply=unit(s.cloudSupply/.55);
  // Sustained inflow maintains a compact foot. Release the foot before
  // the upper reservoir disperses when the supply falls behind demand.
  const active=smooth(incoming);
  column.feed=supply*(.10+.90*active)*(1-.8*drying);
  column.stored=unit(s.cloud/.55);
  // A sampled section may be above/below a local imported LCL. Reduce
  // its positional influence smoothly as the two heights separate.
  const follow=current?unit(1-Math.abs(s.base-level.y)/300)*unit(current.strength/2):0;
  const x=s.cloudX??s.x,z=s.cloudZ??s.z;
  column.x=x+follow*((current?.x??x)-x);
  column.z=z+follow*((current?.z??z)-z);
  column.radius=feeder?.radius||s.radius;
  caps[i]={...s,moistColumn:column};
 }
 return caps;
}
