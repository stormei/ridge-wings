import {cloudShear} from './cloud-shear.js';
import {frontValue} from './weather-grid.js';
// Project-owned reduced-order soaring weather model. Coordinates: x east,
// y up, z south; metres, seconds, m/s. The implementation is original and
// uses public gliding/weather documentation only as behavioural reference.
import {atmosphericColumn,interpolateLayer,resolveProfile} from './atmosphere-profile.js';
import {stationChannel,upperCoreFactor,coreSpread,leeGustScale} from './norwegian-flow.js';
import {fryaWind} from './frya-day.js';
import {channelWind,valleyFlow,massifLift,streetFlow} from './regional-flow.js';
import {slopeWind,mountainWave} from './terrain-airflow.js';
import {advanceThermalSite,parcelSlice,cloudSlice} from './thermal-parcels.js';
import {thermalCore} from './thermal-core.js';
import {convectiveVariance,convectiveVelocity,plumeFieldFactor,presetConvectiveVelocity,radialEnergyIntegral} from './convective-boundary-layer.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
function hash(x,z,s=0){let n=Math.imul(x,374761393)^Math.imul(z,668265263)^Math.imul(s,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
function noise(x,z,s){const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b);return ((hash(a,b,s)*(1-u)+hash(a+1,b,s)*u)*(1-v)+(hash(a,b+1,s)*(1-u)+hash(a+1,b+1,s)*u)*v)*2-1;}

// Existing land-class heating factors only. Paved surfaces have no calibrated
// factor, so use the existing unknown class. Keep terrain heights in scene m.
const coverCodes={forest:1,'scrub/heath':2,grass:3,agriculture:4,wetland:5,urban:6,rock:7,snow:8};
export function createSoaringWeather({terrain,height:legacyHeight,isWater=()=>false,landClass=()=>0,seed=731,initialAnchors=[]}){
 const originalTerrain=terrain;
 let regional=false;
 const coverage={queries:0,missing:0,incompleteRidge:0};
 const height=terrain?(x,z,info)=>{
  coverage.queries++;
  const y=terrain.frame.toSceneY(terrain.atmosphereMsl(x,z,info));
  // NaN propagates through partial differences. Null would create false
  // zero-height cliffs at the coverage boundary.
  if(y===null){coverage.missing++;return NaN;}
  return y;
 }:legacyHeight;
 function surface(x,z){
  if(!terrain)return {h:height(x,z),water:isWater(x,z),land:landClass(x,z)};
  const info={},ground=height(x,z,info);
  // A source neighbourhood can cross the survey edge. Reject missing
  // relief before consulting any optional shoreline data.
  if(!Number.isFinite(ground))return {h:ground,water:false,land:0};
  return {h:ground,water:info.surface==='water'||(info.regionalWeight!==1&&isWater(x,z,ground)),land:coverCodes[info.surface]??0};
 }
 let time=0,settings={atmosphere:'legacy',windFrom:260,windMps:6.17,turbulence:.25,ridge:1,cloudBase:1600,cover:.38,hourOfDay:14,sun:{x:0,y:.7,z:.7}};
 const cell=1300,anchorCache=new Map(initialAnchors),thermalSites=new Map();
 const importedColumns=new WeakMap();
 const modes=[[1,0],[0,1],[1,1],[1,-1]].map(([x,z],index)=>
  ({x,z,phase:2*Math.PI*hash(index,0,seed+201),frequency:Math.hypot(x,z)}));

 function surfaceFactor(kind){
  // 0 unknown, 1 forest, 2 scrub, 3 grass, 4 cultivated, 5 wetland, 6 urban.
  return [1,.7,.84,.94,1.06,.48,1.08,1.12,.14][kind]??1;
 }
 function terrainNormal(x,z,d=140){
  const h=height(x,z),gx=(height(x+d,z)-height(x-d,z))/(2*d),gz=(height(x,z+d)-height(x,z-d))/(2*d);
  return {h,gx,gz};
 }
 function anchor(i,j){
  const key=`${i}:${j}`,old=anchorCache.get(key),ttl=48+24*hash(i,j,seed+91);
  if(old&&time-old.cachedAt<ttl)return old;
  // Evaluate several stable trigger candidates, then keep one source per cell.
  // Elevated, dry/open ground wins without moving the source when the sun moves.
  const candidates=[];
  for(let k=0;k<3;k++){
   const x=(i+.12+.76*hash(i,j,seed+11+k*2))*cell,z=(j+.12+.76*hash(i,j,seed+12+k*2))*cell;
   const ground=surface(x,z);
   // Retry incomplete cells as soon as rasters arrive. Do not cache a
   // missing candidate as water or bias its peers' prominence with zero.
   if(terrain&&!Number.isFinite(ground.h))return {h:null};
   candidates.push({x,z,...ground});
  }
  const mean=candidates.reduce((sum,c)=>sum+(Number.isFinite(c.h)?c.h:0),0)/candidates.length;
  let best=null,bestScore=-Infinity;
  for(let k=0;k<candidates.length;k++){
   const c=candidates[k];if(c.water||!Number.isFinite(c.h))continue;
   const prominence=clamp((c.h-mean)/90,-.6,.8);
   const score=surfaceFactor(c.land)+prominence*.32+hash(i,j,seed+40+k)*.12;
   if(score>bestScore){bestScore=score;best=c;}
  }
  if(!best)best={...candidates[0],water:true};
  const slope=best.water?{h:best.h,gx:0,gz:0}:terrainNormal(best.x,best.z);
  if(terrain&&(!Number.isFinite(slope.gx)||!Number.isFinite(slope.gz)))return {h:null};
  const value={...best,...slope,cachedAt:time};
  if(regional&&!best.water)value.valley=valleyFlow(best.x,best.z,best.h,height);
  if(anchorCache.size>=1024)anchorCache.delete(anchorCache.keys().next().value);
  anchorCache.set(key,value);return value;
 }
 function wind(agl,altitude=agl,x=0,z=0){
  const profile=settings.atmosphere==='legacy'?null:resolveProfile(settings.atmosphere);
  if(settings.atmosphere==='frya')return fryaWind(x,z,agl,settings.windMps,settings.windFrom);
  const surfaceAngle=(settings.windFrom+180)*Math.PI/180;
  if(profile?.windLayers){
   const layers=profile.windLayers,surface=profile.windReference??layers[0];
   // The 10 m forecast already includes surface drag. Preserve the input
   // profile above that level, tapering only below it using local relief.
   // Pressure heights remain relative to the airport, not local terrain.
   const altitudeAboveSurface=Math.max(layers[0].height,altitude);
   const nearSurface=mix(.48,1,smooth(agl/(layers[0].height-(profile.surfaceOffset??0))));
   let weight=1/Math.max(10000,x*x+z*z);
   let east=interpolateLayer(layers,altitudeAboveSurface,'x')*weight;
   let south=interpolateLayer(layers,altitudeAboveSurface,'z')*weight;
   for(const region of profile.regions??[]){
    if(!region.windLayers)continue;
    const distanceSquared=(x-region.x)**2+(z-region.z)**2;
    const w=1/Math.max(10000,distanceSquared);
    east+=interpolateLayer(region.windLayers,altitudeAboveSurface,'x')*w;
    south+=interpolateLayer(region.windLayers,altitudeAboveSurface,'z')*w;
    weight+=w;
   }
   return {x:(settings.windMps*Math.sin(surfaceAngle)+east/weight-surface.x)*nearSurface,
    z:(-settings.windMps*Math.cos(surfaceAngle)+south/weight-surface.z)*nearSurface};
  }
  const layer=smooth(Math.max(0,agl)/1800);
  const a=surfaceAngle+(profile?.veer??0)*layer*Math.PI/180;
  const speed=settings.windMps*mix(.42,1,smooth(Math.max(0,agl)/220))*mix(1,profile?.upperWind??1,layer);
  return {x:Math.sin(a)*speed,z:-Math.cos(a)*speed};
 }
 function solarHeating(x,z){
  const daylight=smooth((settings.sun.y+.015)/.38);
  const afternoon=mix(.86,1.04,smooth((settings.hourOfDay-9)/5));
  const profile=settings.atmosphere==='imported'?resolveProfile('imported'):null;
  const field=profile?.fronts;
  const local=field&&x!==undefined?frontValue(field,x,z,'radiation'):undefined;
  const radiation=Number.isFinite(local)?local:profile?.radiation;
  if(Number.isFinite(radiation))return Math.min(daylight*afternoon,Math.max(0,radiation)/690);
  const cloudLoss=1-.88*smooth((settings.cover-.42)/.55);
  // Stable preset represents weak surface forcing below the inversion.
  return daylight*afternoon*cloudLoss*(regional&&settings.atmosphere==='stable'?.06:1);
 }
 function channel(x,z,ground,shape,background,agl,gx,gz){
  // Taper extra channelling near observed 10 m winds and weaken the
  // thermal breeze in strong through-flow. Preserve mechanical blocking.
  const profile=settings.atmosphere==='imported'?resolveProfile('imported'):null;
  const breeze=profile?.live?1-.8*smooth((Math.hypot(background.x,background.z)-3)/9):1;
  const local=channelWind(shape,background,agl,solarHeating(x,z)*breeze,settings.sun.y,gx,gz);
  if(profile?.live){
   const residual=1-profile.windConfidence*(1-smooth((agl-10)/300));
   local.x*=residual;local.z*=residual;
  }
  // Station-derived profiles already contain near-surface deflection.
  if(terrain?.bjorliAtlas&&settings.atmosphere!=='frya'&&!resolveProfile(settings.atmosphere).windLayers){
   const correction=stationChannel(x,z,ground+583,agl,wind(1800),background);
   if(correction){
    local.x=mix(local.x,correction.x,correction.weight);
    local.z=mix(local.z,correction.z,correction.weight);
   }
  }
  return local;
 }
 function circulation(x,z,heating){
  if(!regional||settings.atmosphere==='stable')return null;
  const depth=resolveProfile(settings.atmosphere).inversion;
  return streetFlow(x,z,wind(150,150),wind(depth*.72,depth*.72),depth,heating);
 }
 function streetAt(x,z,heating){
  if(!settings.terrainFlow||heating<.24)return 1;
  const depth=resolveProfile(settings.atmosphere).inversion;
  const lower=wind(150,150,x,z),upper=wind(depth*.72,depth*.72,x,z);
  const speed=Math.hypot(upper.x,upper.z),shear=Math.hypot(upper.x-lower.x,upper.z-lower.z);
  if(speed<3||shear<.8)return 1;
  const spacing=clamp(depth*2.1,1350,5800);
  const cross=(x*upper.z-z*upper.x)/speed;
  const organization=smooth((shear-.8)/3)*smooth((speed-3)/5)*smooth((heating-.24)/.4);
  return 1+organization*.54*Math.cos(2*Math.PI*cross/spacing+.65*Math.sin((x*upper.x+z*upper.z)/speed/3500));
 }
 function ownCloudShade(a,state,base){
  const cloud=state?.cloud,sun=settings.sun;
  if(!cloud||sun.y<=.15||cloud.amount<.025)return 1;
  const distance=Math.max(0,base-a.h)/sun.y;
  const offset=Math.hypot(cloud.x-sun.x*distance,cloud.z-sun.z*distance);
  return 1-.55*cloud.amount*Math.exp(-.5*(offset/520)**2);
 }
 function terrainSun(a){
  const sun=settings.sun,horizontal=Math.hypot(sun.x,sun.z);
  if(sun.y<=0)return 0;
  if(horizontal<.001)return 1;
  // Sparse, cached horizon samples detect terrain shading across valleys.
  // Each trigger refreshes independently; no terrain rays per rendered frame.
  const direction=Math.atan2(sun.z,sun.x),bucket=Math.round(direction*24);
  if(a.horizonBucket!==bucket||time-(a.horizonTime??-Infinity)>30){
   const ux=sun.x/horizontal,uz=sun.z/horizontal;let horizon=-Infinity;
   for(const d of [160,400,900,1800,3600]){
    const h=height(a.x+ux*d,a.z+uz*d);
    if(Number.isFinite(h))horizon=Math.max(horizon,(h-a.h)/d);
   }
   a.horizon=horizon;a.horizonBucket=bucket;a.horizonTime=time;
  }
  return mix(.12,1,smooth((sun.y/horizontal-a.horizon+.025)/.07));
 }
 function activeSources(p,range,atCloudBase=false,evolve=true,flowOnly=false){
  const out=[],cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell),sun=settings.sun,heating=solarHeating();
  const profile=resolveProfile(settings.atmosphere);
  const upper=atCloudBase?1:coreFactor(p.y,profile);
  const useColumnCache=settings.atmosphere==='imported';
  if(heating<.015&&settings.atmosphere==='legacy')return out;
  for(let i=cx-range;i<=cx+range;i++)for(let j=cz-range;j<=cz+range;j++){
   const a=anchor(i,j);if(a.water||!Number.isFinite(a.h))continue;
   if(settings.atmosphere!=='legacy'){
    // Map and lift-trail samples read the current parcels. Preserve anchor
    // and horizon cache updates, but skip launch work and empty columns.
    const sunlight=terrainSun(a);
    const key=`${i}:${j}`,previous=thermalSites.get(key);
    let sampledSlice;
    if(!evolve){
     if(!previous)continue;
     if(!atCloudBase){
      sampledSlice=parcelSlice(previous,p.y,time);
      if(!sampledSlice||sampledSlice.strength<.16)continue;
     }
    }
    const cadence=hash(i,j,seed+143);
    const regime=cadence<.2?'isolated':cadence>.72?'sustained':'pulsed';
    const siteHeat=profile.fronts?solarHeating(a.x,a.z):heating;
    const street=regional&&(evolve||atCloudBase)?circulation(a.x,a.z,siteHeat):null;
    let initialHeat;
    if(evolve){
     const incidence=clamp((-a.gx*sun.x+sun.y-a.gz*sun.z)/Math.hypot(a.gx,1,a.gz),0,1);
     const exposure=mix(.35,1,smooth(incidence/.72))*sunlight;
     initialHeat=siteHeat*(profile.live?.heatFactor??1)*exposure*surfaceFactor(a.land)*(regional?1+.58*(street?.band??0):streetAt(a.x,a.z,siteHeat));
    }
    const heat=previous?.heat??initialHeat;
    const cached=useColumnCache?importedColumns.get(a):undefined;
    const matching=cached?.profile===profile&&cached.heat===heat;
    const column=matching?cached.column:atmosphericColumn(settings.atmosphere,a.h,heat);
    if(useColumnCache&&!matching)importedColumns.set(a,{profile,heat,column});
    const depth=Math.max(0,column.top-a.h);
    const cloudBase=column.condensation??previous?.cloud.base??a.h;
    let state=previous;
    if(evolve){
     // Convective velocity scale varies approximately with the cube root of
     // layer depth for a fixed sensible heat flux. Stored heat is the flux proxy.
     const forcing=settings.surfaceConvection;
     const measured=Number.isFinite(forcing?.virtualTemperatureFlux);
     const mixedDepth=Math.max(0,profile.inversion-a.h);
     const velocityScale=measured
      ?convectiveVelocity(mixedDepth,forcing.virtualTemperatureFlux,forcing.virtualTemperature)/3.8
      :settings.terrainFlow?Math.cbrt(depth/1500):1;
     // Keep the authored reservoir as the launch cadence and cap proxy. An
     // explicitly nonpositive measured surface flux drains the reservoir.
     const target=(measured&&velocityScale===0?0:initialHeat)*
      (settings.terrainFlow?ownCloudShade(a,previous,cloudBase):1);
     // Compute the terrain deflection once per site, not per parcel.
     const drift=regional&&(!previous||time-previous.time>=10)
      ?channel(a.x,a.z,a.h,a.valley,wind(150,a.h+150,a.x,a.z),150,a.gx,a.gz):null;
     const transport=(agl,x=0,z=0)=>{
      const v=wind(agl,a.h+agl,a.x+x,a.z+z);
      if(drift){
       const factor=Math.exp((150-agl)/500);
       v.x+=drift.x*factor;v.z+=drift.z*factor;
      }
      return v;
     };
     const preset=(!previous||time-previous.time>1200)&&!profile.windLayers&&settings.atmosphere!=='frya'
      ?{surface:(settings.windFrom+180)*Math.PI/180,speed:settings.windMps,
        veer:profile.veer??0,upper:profile.upperWind??1,drift}:null;
     state=advanceThermalSite(previous,time,{target,preset,velocityScale,capacity:a.land===1?420:a.land===6?300:240,
      ground:a.h,top:column.top,base:column.condensation,wind:transport,variation:.8+.4*hash(i,j,seed+4),regime});
     if(useColumnCache&&column.condensation!==null)state.cloud.base=column.condensation;
     thermalSites.delete(key);thermalSites.set(key,state);
     if(thermalSites.size>1024)thermalSites.delete(thermalSites.keys().next().value);
    }
    const slice=atCloudBase?cloudSlice(state,time,cloudBase):sampledSlice??parcelSlice(state,p.y,time);
    if(!slice||slice.strength<.16)continue;
    const widthScale=settings.terrainFlow?clamp(Math.sqrt(depth/1500),.72,1.22):1;
    const referenceRadius=(58+.078*Math.max(0,(atCloudBase?cloudBase:p.y)-a.h))*widthScale;
    const spread=profile.live?0:coreSpread(p.y,profile.inversion,upper);
    const radius=referenceRadius*(1+.30*(upper-1)+.52*spread);
    // The wind sampler never reads cloud appearance or navigation data.
    if(flowOnly){
     out.push({x:a.x+slice.x,z:a.z+slice.z,ground:a.h,top:slice.top,radius,referenceRadius,strength:slice.strength,sourceX:a.x,sourceZ:a.z});
     continue;
    }
    const cap=atCloudBase?slice:state.cloud;
    const cover=profile.fronts?frontValue(profile.fronts,a.x,a.z,'low'):settings.cover;
    const cloud=cap.amount*smooth(cover/.12);
    // Condensation amount is not cloud height. Most caps are shallow; only
    // sources with headroom and a sustained parcel history develop towers.
    const headroom=clamp((slice.top-cloudBase)/900,0,1);
    const age=state.parcels.reduce((sum,p)=>sum+p.age,0)/Math.max(1,state.parcels.length);
    const maturity=smooth(cap.amount/.45);
    const activeGrowth=smooth((cap.supply??0)/.45);
    const development=clamp(((.12+.55*hash(i,j,seed+102)**2)*(.55+.45*smooth(age/500))+headroom*.18)*(.48+.32*maturity+.2*activeGrowth),0,.8);
    const width=.6+.8*hash(i,j,seed+103);
    const cloudRadius=clamp(radius*(3.1+development+.3*maturity)*width,380,1150);
    const shear=atCloudBase?cloudShear(wind,a.h,a.x+cap.x,a.z+cap.z,cloudBase,slice.cloudTop,cloudRadius):undefined;
    out.push({id:key,x:a.x+slice.x,z:a.z+slice.z,ground:a.h,base:cloudBase,top:slice.top,
     radius,strength:slice.strength*(upper-.55*spread),sourceX:a.x,sourceZ:a.z,stage:clamp(state.heat,0,1),
     regime,cloud,cloudSupply:cap.supply??0,cloudTop:slice.cloudTop??slice.top,cloudDevelopment:development,cloudRadius,cloudShear:shear,
     ...(street?{streetOrganization:street.organization,streetSpacing:street.spacing}:{}),
     cloudAspect:1+hash(i,j,seed+104)*.35+.55*Math.max(0,street?.band??0),
     cloudAngle:street?.angle??Math.atan2(slice.z,slice.x),cloudLobe:hash(i,j,seed+106),storedHeat:state.heat,
     cloudX:a.x+cap.x,cloudZ:a.z+cap.z});
    continue;
   }
   const column=settings.atmosphere==='legacy'?null:atmosphericColumn(settings.atmosphere,a.h,heating);
   const top=column?.top??settings.cloudBase,base=column?.condensation??settings.cloudBase;
   const depth=top-a.h;if(depth<280)continue;
   const normalLength=Math.hypot(a.gx,1,a.gz);
   const incidence=clamp((-a.gx*sun.x+sun.y-a.gz*sun.z)/normalLength,0,1);
   const aspect=mix(.35,1,smooth(incidence/.72));
   const cycle=660+hash(i,j,seed+2)*600,phase=(time/cycle+hash(i,j,seed+3))%1;
   const birth=smooth(phase/.16),decay=1-smooth((phase-.62)/.34),life=birth*decay;
   // Some trigger sites never become usable; source density rises with heating
   // while IDs and positions stay stable for navigation and AI.
   const probability=clamp(.22+heating*.7,0,1);
   const activation=smooth((probability-hash(i,j,seed+7))/.14);
   if(activation<=0)continue;
   const surface=surfaceFactor(a.land),variability=.72+.5*hash(i,j,seed+4);
   const peakStrength=4.15*heating*aspect*surface*variability*terrainSun(a)*activation*(column?.strengthScale??1);
   const strength=peakStrength*life;
   if(strength<.16)continue;
   const h=clamp((atCloudBase?base:p.y)-a.h,0,depth),w=wind(h);
   const riseSpeed=Math.max(1.1,peakStrength*.72),driftTime=Math.min(480,h/riseSpeed);
   const meander=noise(i*.73+time/950,j*.73,seed+61)*Math.min(95,h*.08);
   const ws=Math.hypot(w.x,w.z),crossX=ws?-w.z/ws:0,crossZ=ws?w.x/ws:0;
   const radius=58+.078*h;
   if(flowOnly){
    out.push({x:a.x+w.x*driftTime*.64+crossX*meander,z:a.z+w.z*driftTime*.64+crossZ*meander,
     ground:a.h,top,radius,strength,sourceX:a.x,sourceZ:a.z});
    continue;
   }
   const cloudChance=clamp(settings.cover*1.55,0,.94);
   const cloudLife=smooth((phase-.07)/.2)*(1-smooth((phase-.78)/.2));
   const hasCloud=top>=base&&hash(i,j,seed+99)<cloudChance;
   const cloud=hasCloud?clamp(cloudLife*(.5+heating*.5)*smooth(settings.cover/.12)*activation*smooth((strength-.16)/.3),0,1):0;
   const cloudDevelopment=hasCloud?clamp(smooth((phase-.09)/.42)*(1-.32*smooth((phase-.72)/.25))*(.55+.45*hash(i,j,seed+102)),0,1):0;
   out.push({id:`${i}:${j}`,x:a.x+w.x*driftTime*.64+crossX*meander,z:a.z+w.z*driftTime*.64+crossZ*meander,
    ground:a.h,base,top,radius,strength,sourceX:a.x,sourceZ:a.z,stage:phase,
    cloud,cloudDevelopment,cloudRadius:clamp(radius*(2.7+cloudDevelopment*2.1)*(.7+.75*hash(i,j,seed+103)),300,1450),
    cloudAspect:1+Math.min(.55,ws*.025)+hash(i,j,seed+104)*.35,
    cloudAngle:Math.atan2(w.z,w.x)+(hash(i,j,seed+105)-.5)*.8,
    cloudLobe:hash(i,j,seed+106)});
  }
  return out;
 }
 function sources(p,evolve=true){return activeSources(p,3,false,evolve);}
 function mixedLayerMotion(p,profile,sampledGround){
  // The broad circulation closes the variance left unresolved by the
  // sparse trigger lattice. It is part of the buoyancy field, independent
  // of the pilot's small-scale gust setting.
  const local=terrain?surface(p.x,p.z):null;
  const ground=local?local.h:sampledGround??height(p.x,p.z);
  if(!Number.isFinite(ground)||(local?local.water:isWater(p.x,p.z,ground)))return 0;
  const depth=profile.inversion-ground,agl=p.y-ground;
  if(depth<=0||agl<=0||agl>=depth)return 0;
  const fraction=agl/depth,forcing=settings.surfaceConvection;
  const temperature=forcing?.virtualTemperature??profile.temperature+273.15;
  const heating=solarHeating(p.x,p.z)*surfaceFactor(local?local.land:landClass(p.x,p.z));
  const measured=Number.isFinite(forcing?.virtualTemperatureFlux);
  const scale=measured?convectiveVelocity(depth,forcing.virtualTemperatureFlux,temperature)
   :presetConvectiveVelocity(depth,heating,temperature);
  if(scale<=0)return 0;
  const variance=convectiveVariance(fraction);
  const widthAtPeak=(58+.078*depth/(4*.8))*clamp(Math.sqrt(depth/1500),.72,1.22);
  const plumeSpeed=measured?scale*heating:3.8*heating*Math.cbrt(depth/1500);
  const unitVariance=plumeSpeed**2*widthAtPeak**2*1.18*.9*radialEnergyIntegral/(cell*cell);
  const unresolved=variance*Math.max(0,scale*scale-unitVariance/convectiveVariance(1/(4*.8)));
  // Large mixed-layer overturning structures share a representative
  // mid-layer transport velocity. Individual plumes use parcel-height winds.
  // Keep phase continuous across local depth and land-cover changes.
  const length=regional?Math.max(600,profile.inversion):depth;
  const middle=.5*length;
  const velocity=regional?wind(middle):wind(middle,ground+middle,p.x,p.z),k=2*Math.PI/length;
  const east=k*(p.x-velocity.x*time),south=k*(p.z-velocity.z*time);
  let motion=0;
  for(const mode of modes){
   motion+=Math.cos(mode.x*east+mode.z*south+mode.phase+mode.frequency*(regional?2:scale)*time/length);
  }
  const street=circulation(p.x,p.z,solarHeating());
  if(street)motion=motion*Math.sqrt(1-.49*street.organization**2)+1.4*street.band;
  return Math.sqrt(unresolved/2)*motion*smooth(agl/120)*(1-smooth((fraction-.86)/.13));
 }
 function coreFactor(y,profile){
  const name=settings.atmosphere;
  if(regional&&profile.live){
   const offset=profile.surfaceOffset;
   // Positive Frya circling windows, applied only to the resolved core and its return flow.
   return 1.15+.55*smooth(((y-offset)/(profile.inversion-offset)-.31)/.29);
  }
  return regional&&(name==='fair'||name==='strong'||name==='frya')?upperCoreFactor(y,profile.inversion):1;
 }
 function thermal(p,evolve=true,flow,sampledGround){
  if(terrain&&!Number.isFinite(sampledGround??height(p.x,p.z)))return 0;
  let lift=0,gradientX=0,gradientZ=0;
  const profile=resolveProfile(settings.atmosphere);
  const upper=coreFactor(p.y,profile);
  const velocityScale=profile.live?upper:upper-.55*coreSpread(p.y,profile.inversion,upper);
  const gradient=flow&&settings.atmosphere!=='legacy'?{}:null;
  // Include ground triggers upwind of the advected core. A fixed two-cell
  // neighbourhood can drop strong-wind columns while the pilot is inside.
  const {windLayers}=settings.atmosphere==='imported'?resolveProfile('imported'):{};
  const searchWind=windLayers?Math.max(settings.windMps,...windLayers.map(layer=>Math.hypot(layer.x,layer.z))):settings.windMps;
  const driftCells=Math.ceil(Math.min(480,Math.max(0,p.y)/1.1)*searchWind*.64/cell);
  for(const t of activeSources(p,Math.min(6,2+driftCells),false,evolve,true)){
   const h=p.y-t.ground,depth=t.top-t.ground;
   let vertical=smooth(h/120)*(1-smooth((h-depth*.86)/(depth*.13)));
   if(settings.atmosphere!=='legacy'){
    const mixedDepth=profile.inversion-t.ground;
    if(mixedDepth>0){
     const radiusAtPeak=(58+.078*mixedDepth/(4*.8))*
      (settings.terrainFlow?clamp(Math.sqrt(depth/1500),.72,1.22):1);
     vertical*=velocityScale*plumeFieldFactor(h/mixedDepth,radiusAtPeak,t.referenceRadius);
    }
   }
   const w=wind(h,p.y,p.x,p.z),ws=Math.hypot(w.x,w.z),alongX=ws?w.x/ws:1,alongZ=ws?w.z/ws:0;
   const dx=p.x-t.x,dz=p.z-t.z,along=dx*alongX+dz*alongZ,cross=-dx*alongZ+dz*alongX;
   // Wind makes cores irregular and slightly elliptical. Low-frequency
   // modulation avoids a perfectly circular, game-like column.
   const pulse=.88+.18*noise(t.sourceX/1700+time/260,t.sourceZ/1700,seed+72);
   const d2=(along/(t.radius*1.18))**2+(cross/(t.radius*.9))**2;
   const core=Math.exp(-d2/2)*pulse,compensatingSink=Math.exp(-d2/13)/6.5;
   if(settings.atmosphere==='legacy')lift+=t.strength*(core-compensatingSink)*vertical;
   else{
    // Slow, source-stable shoulder movement gives pilots a coherent but not
    // perfectly circular core. Pulse scales lift AND return flow equally.
    const phase=hash(Math.floor(t.sourceX/cell),Math.floor(t.sourceZ/cell),seed+73)*6.283+time/95;
    const width=t.radius*1.18,depth=t.radius*.9,strength=t.strength*pulse*vertical;
    lift+=strength*thermalCore(along/width,cross/depth,phase,gradient);
    if(gradient){
     const a=strength*gradient.along/width,b=strength*gradient.cross/depth;
     gradientX+=a*alongX-b*alongZ;gradientZ+=a*alongZ+b*alongX;
    }
   }
  }
  if(settings.terrainFlow&&settings.atmosphere!=='legacy'){
   lift+=mixedLayerMotion(p,profile,sampledGround);
  }
  // Fit the velocity of the complete circulation, including return sink,
  // without altering the cloud supply or the locations of pilot cues.
  const gain=profile?.convectiveGain??1;
  if(flow)flow.shear=gain*Math.hypot(gradientX,gradientZ);
  return clamp(lift*gain,-3.5,6.5);
 }
 // The maximum roughness follows the updraft boundary. Both wings and the
 // centre sample the same advected eddies without evolving the parcel state twice.
 function convectiveAir(p,evolve=true,sampledGround){
  const flow={shear:0},thermalUp=thermal(p,evolve,flow,sampledGround);
  const amplitude=settings.turbulence*Math.min(1.35,flow.shear*78);
  const w=amplitude?wind(Math.max(0,p.y-height(p.x,p.z)),p.y,p.x,p.z):{x:0,z:0};
  const x=(p.x-w.x*time)/42,z=(p.z-w.z*time)/42,y=p.y/75;
  const gust=axis=>amplitude?amplitude*(.72*noise(x+y,z-y,seed+axis)+.28*noise(x*2.4-y,z*2.4+time*.08,seed+axis+7)):0;
  return {thermal:thermalUp,up:thermalUp+gust(42),east:gust(40)*.55,north:-gust(41)*.55,shear:flow.shear,amplitude};
 }
 function gradient(x,z,d){return {x:(height(x+d,z)-height(x-d,z))/(2*d),z:(height(x,z+d)-height(x,z-d))/(2*d)};}
 function incompleteRidge(ground,agl,w){
  coverage.incompleteRidge++;
  return {ground,agl,w,speed:Math.hypot(w.x,w.z),gx:0,gz:0,ridge:0,shelter:0,incomplete:true};
 }
 // Shared mechanical flow: both aircraft forces and ridge condensation use
 // these slopes, shelter and height decay, rather than separate ridge rules.
 function ridgeFlow(p){
  const ground=height(p.x,p.z);
  // Without ground there is no defensible AGL. Retain the configured
  // horizontal wind and suppress all terrain forcing until recovery.
  if(!Number.isFinite(ground)){
   const angle=(settings.windFrom+180)*Math.PI/180;
   return {ground:null,agl:null,w:{x:settings.windMps*Math.sin(angle),z:-settings.windMps*Math.cos(angle)},
    speed:settings.windMps,gx:0,gz:0,ridge:0,shelter:0,incomplete:true};
  }
  const agl=Math.max(0,p.y-ground);
  const fine=gradient(p.x,p.z,110),broad=gradient(p.x,p.z,420);
  const gx=fine.x*.38+broad.x*.62,gz=fine.z*.38+broad.z*.62;
  const background=wind(agl,p.y,p.x,p.z);
  if(!Number.isFinite(gx)||!Number.isFinite(gz))return incompleteRidge(ground,agl,background);
  const advanced=settings.terrainFlow&&settings.atmosphere!=='legacy';
  const w=advanced?slopeWind({p,ground,agl,gx,gz,wind:background,sun:settings.sun,heating:solarHeating(p.x,p.z),height,regional}):background;
  let valley;
  if(regional&&agl<1350){
   valley=channel(p.x,p.z,ground,valleyFlow(p.x,p.z,ground,height),background,agl,gx,gz);
   w.x+=valley.x;w.z+=valley.z;
  }
  const speed=Math.hypot(w.x,w.z),ux=speed?w.x/speed:0,uz=speed?w.z/speed:0;
  const upwindNear=height(p.x-ux*420,p.z-uz*420),upwindFar=height(p.x-ux*850,p.z-uz*850);
  const downwind=height(p.x+ux*520,p.z+uz*520);
  if(!Number.isFinite(upwindNear)||!Number.isFinite(upwindFar)||!Number.isFinite(downwind))return incompleteRidge(ground,agl,background);
  const obstacle=Math.max(upwindNear,upwindFar)-ground;
  const shelter=smooth((obstacle-agl*.55-35)/260);
  const localSlope=w.x*gx+w.z*gz;
  const approachingRise=Math.max(0,(downwind-ground)/520)*speed*.34;
  const verticalReach=280+Math.min(380,Math.max(0,downwind-ground)*.65);
  let ridge=(localSlope*.72+approachingRise)*Math.exp(-agl/verticalReach);
  ridge-=shelter*speed*.2*Math.exp(-agl/620);
  ridge=clamp(ridge*settings.ridge,-4.5,5.5);
  if(regional)ridge=massifLift(p,height,w,agl,ridge,settings.ridge);
  return {ridge,ground,agl,w,speed,gx,gz,shelter,...(regional?{valley}: {})};
 }
 let ridgeCloudCache=null;
 function ridgeCloudKey(p,includeTime=true){return [Math.floor(p.x/cell),Math.floor(p.z/cell),includeTime?Math.floor(time/5):0,settings.atmosphere,settings.windFrom,settings.windMps,settings.cover,settings.cloudBase,settings.ridge,settings.terrainFlow,settings.hourOfDay].join(':');}
 function ridgeCloudSources(p){
  const key=ridgeCloudKey(p);
  if(ridgeCloudCache?.key===key)return ridgeCloudCache.sources;
  const out=[],cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell);
  const w=wind(300,p.y,p.x,p.z),speed=Math.hypot(w.x,w.z);
  const field=settings.atmosphere==='imported'?resolveProfile('imported').fronts:null;
  if(speed>1&&(settings.cover>0||field)){
   const ux=w.x/speed,uz=w.z/speed;
   for(let i=cx-7;i<=cx+7;i++)for(let j=cz-7;j<=cz+7;j++){
    const a=anchor(i,j);if(!Number.isFinite(a.h))continue;
    const cover=field?frontValue(field,a.x,a.z,'low'):settings.cover;
    if(cover<=0)continue;
    const base=field?frontValue(field,a.x,a.z,'base'):settings.atmosphere==='legacy'?settings.cloudBase:atmosphericColumn(settings.atmosphere,0,0).condensation;
    // Follow an incoming streamline from 1.8 km upwind, 120 m AGL.
    // Condensation requires an actual crossing of the regional dew-point
    // level, not merely the presence of elevated terrain.
    let x=a.x-ux*1800,z=a.z-uz*1800,y=height(x,z)+120;
    if(!Number.isFinite(y)||y>=base)continue;
    let crossing=null;
    for(let step=0;step<12;step++){
     const flow=ridgeFlow({x,y,z});
     if(flow.incomplete||!Number.isFinite(flow.ridge)||flow.speed<.5)break;
     const dt=Math.min(60,150/flow.speed),nextY=y+flow.ridge*dt;
     x+=ux*150;z+=uz*150;
     // This reduced flow cannot follow a streamline through a mountain.
     const nextGround=height(x,z);
     if(!Number.isFinite(nextGround)||nextY<nextGround+20)break;
     if(y<base&&nextY>=base&&flow.ridge>.1){crossing={x,z,rise:flow.ridge};break;}
     y=nextY;
    }
    if(crossing)out.push({id:`ridge:${i}:${j}`,kind:'ridge',...crossing,ground:a.h,base,top:base+250,
     sourceX:a.x-ux*1800,sourceZ:a.z-uz*1800,radius:220,strength:crossing.rise,
     cloud:clamp(crossing.rise/3,0,.85)*smooth(cover/.3),cloudTop:base+250,cloudDevelopment:.15,
     cloudRadius:650,cloudAspect:1.8,cloudAngle:Math.atan2(uz,ux)+Math.PI/2,cloudLobe:hash(i,j,seed+111)});
   }
  }
  ridgeCloudCache={key,sources:out};return out;
 }
 function sample(p,evolve=true){
  const {ridge,ground,agl,w,speed,gx,gz,shelter,incomplete,valley}=ridgeFlow(p);
  if(ground===null)return {east:w.x,north:-w.z,up:0,thermal:0,ridge:0,wave:0,rotor:0,rotorUp:0,
   turbulence:0,convectiveShear:0,convectiveGust:0,shelter:0,agl:null};
  let wave=0,rotor=0,rotorUp=0;
  if(!incomplete&&settings.terrainFlow&&settings.atmosphere!=='legacy'){
   const profile=resolveProfile(settings.atmosphere);
   const layer=profile.live?.wave;
   const stability=layer?.stability??smooth((.0072-profile.lapse)/.003);
   ({wave,rotor,rotorUp=0}=mountainWave({p,height,ground,agl,wind:layer?.wind??wind(1800,p.y+800,p.x,p.z),frequency:layer?.frequency,transmission:layer?.transmission,stability,ridge:settings.ridge,shelter,regional}));
  }
  const convection=convectiveAir(p,evolve,ground),th=convection.thermal;
  const roughness=Math.min(1.8,Math.hypot(gx,gz)*speed*.22);
  const mechanical=(.1+roughness+shelter*1.35)*Math.exp(-agl/700);
  const convective=settings.atmosphere==='legacy'?Math.min(1.1,Math.abs(th)*.24):0;
  const amplitude=settings.turbulence*(mechanical+convective+rotor*3.8);
  const nx=(p.x-w.x*time)/115,nz=(p.z-w.z*time)/115;
  const gust=axis=>amplitude*(noise(nx,nz,seed+axis)*.74+noise(nx*2.7+time*.13,nz*2.7,seed+axis+10)*.26);
  const flow=1-.38*shelter-.85*rotor;
  const gustX=gust(1),gustZ=gust(2);
  const scale=regional?leeGustScale(agl,rotor,gustX,gustZ):1;
  const east=w.x*flow+gustX*scale+convection.east,north=-w.z*flow-gustZ*scale+convection.north,turb=gust(3);
  const extra=regional?{valleyEast:valley?.x??0,valleyNorth:-(valley?.z??0),
   street:circulation(p.x,p.z,solarHeating())?.band??0}:{};
  return {...extra,east,north,up:clamp(ridge+convection.up+wave+rotorUp+turb,-7.5,8.5),thermal:th,ridge,wave,rotor,rotorUp,
   turbulence:turb+convection.up-th,convectiveShear:convection.shear,convectiveGust:convection.up-th,shelter,agl};
 }
 return {
  configure(next){
   if(next.atmosphere&&next.atmosphere!==settings.atmosphere)thermalSites.clear();
   // Babylon exposes the coordinates as accessors. Copy the public values
   // into the worker payload and retain unchanged axes for partial updates.
   const {x=settings.sun.x,y=settings.sun.y,z=settings.sun.z}=next.sun??{};
   settings={...settings,...next,sun:{x,y,z}};
   const active=!!(originalTerrain&&settings.regionalTerrain&&settings.terrainFlow&&settings.atmosphere!=='legacy');
   const selected=active?settings.regionalTerrain:originalTerrain;
   if(terrain!==selected){
    anchorCache.clear();thermalSites.clear();ridgeCloudCache=null;
    terrain=selected;regional=active;
   }
  },
  setTime(t){if(t<time){anchorCache.clear();thermalSites.clear();ridgeCloudCache=null;}time=t;},sample,thermal,convectiveAir,sources,ridgeAt:ridgeFlow,
  cloudSources(p,ridgeSources){return [...activeSources(p,9,true),...(ridgeSources??ridgeCloudSources(p))];},
  ridgeCloudSources,ridgeCloudKey,
  airSurface:()=>terrain,
  ridgeCloudJob(p){
   const anchors=[],cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell);
   for(let i=cx-7;i<=cx+7;i++)for(let j=cz-7;j<=cz+7;j++)anchors.push([`${i}:${j}`,{...anchor(i,j)}]);
   return {p:{x:p.x,y:p.y,z:p.z},time,settings:{...settings,regionalTerrain:undefined,sun:{...settings.sun}},seed,anchors};
  },
  atmosphere(){return settings.atmosphere==='legacy'?null:atmosphericColumn(settings.atmosphere,0,solarHeating());},
  thermalCeiling(){return settings.atmosphere==='legacy'?settings.cloudBase:resolveProfile(settings.atmosphere).inversion;},
  nearest(p){return sources(p).map(t=>({...t,distance:Math.hypot(t.x-p.x,t.z-p.z)})).sort((a,b)=>a.distance-b.distance)[0]??null;},
  stats(){return {...(regional?{regionalAir:true}:{}),...(terrain?{terrainCoverage:{...coverage}}:{}),cachedTerrainCells:anchorCache.size,thermalSites:thermalSites.size,parcels:[...thermalSites.values()].reduce((sum,s)=>sum+s.parcels.length,0)};}
 };
}
