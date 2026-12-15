// Reduced-order entraining ascent. Heights are m in the sounding datum,
// temperatures K, pressure Pa, energy J/kg, and water kg/kg of moist air.
const gravity=9.80665, cp=1004, dryGas=287.05, latent=2.5e6, gridStep=25;
const kelvin=273.15, dryWaterRatio=.622;
const saturationPressure=t=>611.2*Math.exp(17.67*(t-kelvin)/(t-29.65));
const humidity=(e,p)=>dryWaterRatio*e/(p-(1-dryWaterRatio)*e);
const densityTemperature=(t,vapor,liquid)=>t*(1+.61*vapor-liquid);
const staticEnergy=(t,z,vapor)=>cp*t+gravity*z+latent*vapor;

export function prepareSounding(profile,interpolate){
 const levels=profile.sounding;
 if(!levels||levels.length<3||!Number.isFinite(profile.inversion)||profile.inversion<=0)return null;
 if(levels.filter(level=>Number.isFinite(level.temperature)&&Number.isFinite(level.dewPoint)).length<3
  ||levels.at(-1).height<profile.inversion)return null;
 const origin=Math.min(0,levels[0].height);
 const grid=[];
 let pressure=(profile.pressureHpa??1013.25)*100;
 let previousTemperature=interpolate(levels,origin,'temperature')+kelvin;
 for(let z=origin;z<profile.inversion+gridStep;z+=gridStep){
  const temperature=interpolate(levels,z,'temperature')+kelvin;
  const dewPoint=Math.min(temperature,interpolate(levels,z,'dewPoint')+kelvin);
  // Hydrostatic reduction from the supplied pressure datum using layer temperature.
  if(grid.length)pressure*=Math.exp(-gravity*gridStep/(dryGas*(temperature+previousTemperature)/2));
  grid.push({temperature,dewPoint,pressure});
  previousTemperature=temperature;
 }
 return {origin,grid};
}

function ambientAt({origin,grid},z){
 const index=Math.min(grid.length-2,Math.max(0,Math.floor((z-origin)/gridStep)));
 const lower=grid[index], upper=grid[index+1];
 const fraction=(z-origin)/gridStep-index;
 const temperature=lower.temperature+(upper.temperature-lower.temperature)*fraction;
 const dewPoint=lower.dewPoint+(upper.dewPoint-lower.dewPoint)*fraction;
 const pressure=lower.pressure+(upper.pressure-lower.pressure)*fraction;
 return {temperature,pressure,vapor:humidity(saturationPressure(dewPoint),pressure)};
}

function parcelAt(energy,totalWater,z,pressure){
 const dry=(energy-gravity*z-latent*totalWater)/cp;
 if(totalWater<=humidity(saturationPressure(dry),pressure)){
  return {temperature:dry,vapor:totalWater,liquid:0};
 }
 let low=dry, high=(energy-gravity*z)/cp;
 for(let i=0;i<26;i++){
  const t=(low+high)/2;
  if(staticEnergy(t,z,humidity(saturationPressure(t),pressure))<energy)low=t;
  else high=t;
 }
 const temperature=(low+high)/2;
 const vapor=Math.min(totalWater,humidity(saturationPressure(temperature),pressure));
 return {temperature,vapor,liquid:totalWater-vapor};
}

function buoyancy(parcel,ambient){
 return gravity*(densityTemperature(parcel.temperature,parcel.vapor,parcel.liquid)
  /densityTemperature(ambient.temperature,ambient.vapor,0)-1);
}

export function moistAscent(sounding,ground,inversion,temperature,dewPoint,excess,entrainment){
 if(excess<=0||inversion<=ground)return {condensation:null,top:ground};
 const local=ambientAt(sounding,ground);
 let totalWater=humidity(saturationPressure(dewPoint+kelvin),local.pressure);
 let energy=staticEnergy(temperature+kelvin+excess,ground,totalWater);
 // Small initial kinetic energy follows the approved 1 m/s prototype.
 let kinetic=.5, condensation=null, z=ground;
 let last=buoyancy(parcelAt(energy,totalWater,z,local.pressure),local);
 const fullDilution=-Math.expm1(-entrainment*gridStep);
 const fullDecay=Math.exp(-2*entrainment*gridStep);
 while(z<inversion){
  const upper=Math.min(z+gridStep,inversion), distance=upper-z;
  const middle=(upper+z)/2, mixed=ambientAt(sounding,middle);
  const dilution=distance===gridStep?fullDilution:-Math.expm1(-entrainment*distance);
  energy+=(staticEnergy(mixed.temperature,middle,mixed.vapor)-energy)*dilution;
  totalWater+=(mixed.vapor-totalWater)*dilution;
  const ambient=ambientAt(sounding,upper);
  const parcel=parcelAt(energy,totalWater,upper,ambient.pressure);
  const next=buoyancy(parcel,ambient);
  const decay=distance===gridStep?fullDecay:Math.exp(-2*entrainment*distance);
  const effectiveDistance=entrainment===0?distance:(1-decay)/(2*entrainment);
  const nextKinetic=kinetic*decay+(last+next)*effectiveDistance/2;
  if(nextKinetic<=0)return {condensation,top:z+distance*kinetic/(kinetic-nextKinetic)};
  if(parcel.liquid>0&&condensation===null)condensation=upper;
  z=upper;
  kinetic=nextKinetic;
  last=next;
 }
 return {condensation,top:inversion};
}
