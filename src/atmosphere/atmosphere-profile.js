import {moistAscent,prepareSounding} from './imported-moist-plume.js';

// Original reduced-order boundary-layer model, not a numerical weather forecast.
// Heights are metres above the airport datum; lapse rates are K/m.
export const ATMOSPHERE_PROFILES=Object.freeze({
 // 12 UTC Bjorli surface and Bjorli–Fokstua temperature gradient.
 frya:{convectiveGain:1.33,temperature:12.5,dewPoint:4.73,lapse:.0076,inversion:1900,excess:5.5,upperWind:1.57,veer:-46},
 fair:{temperature:22,dewPoint:11,lapse:.0065,inversion:2200,excess:5.5,upperWind:1.25,veer:12},
 // A warmer, less stable mixed layer with a higher cap. The same column
 // calculation drives lift and condensation; no separate lift multiplier.
 strong:{temperature:26,dewPoint:12,lapse:.007,inversion:3000,excess:8,upperWind:1.3,veer:12},
 blue:{temperature:25,dewPoint:1,lapse:.0068,inversion:1900,excess:5.8,upperWind:1.35,veer:18},
 stable:{temperature:17,dewPoint:10,lapse:.0045,inversion:950,excess:3.2,upperWind:1.15,veer:8}
});
// Authored regional sky budgets, not a forecast of observed cloud percentage.
// Local condensation/terrain heating still supplies the spatial thermal signal.
export function soaringCloudSettings(name='fair'){
 const model=Object.hasOwn(ATMOSPHERE_PROFILES,name)?name:'fair';
 const p=ATMOSPHERE_PROFILES[model],base=Math.max(0,p.temperature-p.dewPoint)*125;
 const depth=Math.max(0,p.inversion-base);
 return {'cloud-base':String(base),'cloud-depth':String(depth),
  'cloud-cover':String(depth>0?{frya:38,fair:38,strong:48,blue:0,stable:12}[model]:0),
  'high-cloud-cover':String(['fair','strong'].includes(model)?18:0),'high-cloud-base':'6500',
  'ridge-setting':'100','rain-setting':'0'};
}
const importedPlumeEntrainment=.001;
let importedProfile=null, importedSounding=null;
// Extend only the missing top of a regional wind profile. Use the nearest
// reporting column for pressure heights and timeline knots. Pressure surfaces
// move vertically, so a greater height alone is not a new level.
// Work from original columns only, once per weather update, never per probe.
export function regionalWinds(profile){
 if(profile.regionsPrepared||!profile.windLayers?.length||!profile.regions?.length)return profile;
 const columns=[{x:0,z:0,windLayers:profile.windLayers},...profile.regions];
 function complete(column){
  const local=column.windLayers;
  if(!local?.length)return local;
  const top=local.at(-1);
  if(local.length>1&&!top.pressure)return local;
  const distance=p=>(p.x-column.x)**2+(p.z-column.z)**2;
  const donors=columns.filter(p=>p!==column&&p.windLayers?.length)
   .sort((a,b)=>distance(a)-distance(b));
  const layers=local.slice();
  // Choose the nearest geometry separately for each missing pressure.
  // An available 500 hPa wind must not shadow a farther 700 hPa report.
  const sources=new Map();
  for(const donor of donors)for(const layer of donor.windLayers){
   if(layer.pressure<(top.pressure??Infinity)&&layer.height>top.height&&!sources.has(layer.pressure)){
    sources.set(layer.pressure,donor);
   }
  }
  for(const [pressure,donor] of [...sources].sort(([a],[b])=>b-a)){
   for(const layer of donor.windLayers){
    if(layer.pressure!==pressure||layer.height<=layers.at(-1).height)continue;
    // On each pressure surface combine horizontal vectors, never bearings.
    // Where both columns report the local top pressure, give equal weight
    // to transferring the donor wind and transferring its vertical shear.
    // Do not carry surface friction or an unmatched level up the column.
    let weight=0,x=0,z=0;
    for(const peer of donors){
     const wind=peer===donor?layer:peer.windLayers.find(p=>p.pressure===layer.pressure);
     if(!wind)continue;
     const anchor=top.pressure&&peer.windLayers.find(p=>p.pressure===top.pressure);
     const w=1/Math.max(10000,distance(peer));
     weight+=w;
     x+=(wind.x+(anchor?(top.x-anchor.x)*.5:0))*w;
     z+=(wind.z+(anchor?(top.z-anchor.z)*.5:0))*w;
    }
    layers.push({...layer,x:x/weight,z:z/weight});
   }
  }
  return layers;
 }
 return {...profile,regionsPrepared:true,windLayers:complete(columns[0]),
  regions:profile.regions.map(p=>({...p,windLayers:complete(p)}))};
}
export function setImportedAtmosphere(profile){
 importedProfile={...regionalWinds(profile)};
 importedSounding=prepareSounding(importedProfile,interpolateLayer);
}
export function resolveProfile(name){return name==='imported'&&importedProfile?importedProfile:ATMOSPHERE_PROFILES[name]??ATMOSPHERE_PROFILES.fair;}
export function interpolateLayer(layers,height,key){
 let lower;
 for(const point of layers){
  if(!Number.isFinite(point[key]))continue;
  if(point.height>=height){
   if(!lower)return point[key];
   const t=(height-lower.height)/(point.height-lower.height);
   return lower[key]+(point[key]-lower[key])*t;
  }
  lower=point;
 }
 return lower?.[key];
}

export function importedFlightAtmosphere(altitude,elevation){
 const profile=resolveProfile('imported');
 const height=Math.max(2+(profile.surfaceOffset??0),altitude);
 const levels=profile.sounding??[];
 const reference=levels.at(-1);
 const localTemperature=interpolateLayer(levels,height,'temperature')??profile.temperature-height*profile.lapse;
 const aboveSounding=Math.max(0,height-(reference?.height??height));
 const isaTemperature=15-.0065*Math.min(11000,altitude+elevation);
 return {deltaRankine:(localTemperature-aboveSounding*.0065-isaTemperature)*1.8,
  pressurePsf:(profile.pressureHpa??1013.25)*100/47.88025898};
}

// Bolton's parcel condensation temperature with a dry-adiabatic ascent.
function liftingCondensationHeight(temperature,dewPoint){
 const t=temperature+273.15,d=Math.min(t,dewPoint+273.15);
 const lcl=1/(1/(d-56)+Math.log(t/d)/800)+56;
 return Math.max(0,(t-lcl)/.0098);
}

export function cloudBase(profile){
 const {temperature,dewPoint,sounding}=profile;
 return (profile.surfaceOffset??0)+(sounding?.length>2?liftingCondensationHeight(temperature,dewPoint):Math.max(0,temperature-dewPoint)*125);
}
// Convective cloud depth cannot extend through the profile's inversion merely
// because the legacy graphical depth slider is set to a taller layer.
export function atmosphericCloudLayer(name,requestedDepth){
 const profile=resolveProfile(name);
 const base=cloudBase(profile);
 return {base,depth:Math.max(0,Math.min(requestedDepth,profile.inversion-base))};
}
export function atmosphericColumn(name,ground,heating){
 const p=resolveProfile(name);
 const sounding=p.sounding?.length>2?p.sounding:null;
 const temperature=(sounding?interpolateLayer(sounding,ground,'temperature'):undefined)??p.temperature-ground*p.lapse;
 const dewPoint=Math.min(temperature,(sounding?interpolateLayer(sounding,ground,'dewPoint'):undefined)??p.dewPoint-ground*.002);
 let condensation=Math.max(ground,cloudBase(p));
 const excess=p.excess*Math.max(0,heating);
 // Find the first loss of buoyancy, with a representative moist lapse rate above condensation.
 let top=Math.max(ground,Math.min(p.inversion,ground+excess/Math.max(.001,.0098-p.lapse)));
 if(name==='imported'&&importedSounding){
  ({condensation,top}=moistAscent(importedSounding,ground,p.inversion,temperature,dewPoint,excess,importedPlumeEntrainment));
 }else if(sounding&&excess>0&&p.inversion>ground){
  top=p.inversion;
  let lower=ground,previous=excess;
  for(const upper of [...sounding.map(point=>point.height).filter(height=>height>ground&&height<p.inversion),p.inversion]){
   const dryDepth=Math.max(0,Math.min(upper,condensation)-ground);
   const moistDepth=upper-ground-dryDepth;
   const buoyancy=temperature+excess-dryDepth*.0098-moistDepth*.007-interpolateLayer(sounding,upper,'temperature');
   if(buoyancy<=0){top=lower+(upper-lower)*previous/(previous-buoyancy);break;}
   lower=upper;previous=buoyancy;
  }
 }
 return {temperature,dewPoint,condensation,top,
  strengthScale:Math.min(1.5,Math.sqrt(Math.max(0,top-ground)/1500)),
  upperWind:p.upperWind,veer:p.veer};
}
