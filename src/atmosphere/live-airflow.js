import {interpolateLayer} from './atmosphere-profile.js';

const ramp=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

// Prefer reports in the same terrain band. A forecast cell can sit hundreds
// of metres above a gorge. Use the air DEM for representativeness only.
export function terrainWeight(msl,stationMsl,scale){
 return 1/(1+((msl-stationMsl)/scale)**2);
}

// Use the free-air layer crossing the massif, independent of camera or
// aircraft height. Heights in both arrays are relative to the airfield.
export function liveForcing(profile){
 const {sounding,windLayers,temperature,dewPoint,surfaceOffset=0,inversion}=profile;
 const bottom=Math.max(surfaceOffset+350,900);
 const top=Math.min(bottom+1200,sounding.at(-1).height,windLayers.at(-1).height);
 const forcing={};
 if(top-bottom>=500){
  const t0=interpolateLayer(sounding,bottom,'temperature');
  const t1=interpolateLayer(sounding,top,'temperature');
  const n2=9.81*(.0098+(t1-t0)/(top-bottom))/(273.15+(t0+t1)/2);
  const frequency=Math.sqrt(Math.max(0,n2));
  const component=(y,k)=>interpolateLayer(windLayers,y,k);
  const x=component(bottom,'x'),z=component(bottom,'z');
  const u=component(top,'x'),v=component(top,'z');
  const alignment=(x*u+z*v)/Math.max(1,Math.hypot(x,z)*Math.hypot(u,v));
  if(Number.isFinite(frequency+alignment)){
   // Check transmission through each reported layer to about 5 km MSL.
   // Opposing winds aloft interrupt propagation even in stable ridge air.
   const length=Math.max(1,Math.hypot(x+u,z+v));
   let coherence=1;
   for(const level of windLayers){
    if(level.height<=top||level.height>4800)continue;
    const projected=((x+u)*level.x+(z+v)*level.z)/length;
    coherence=Math.min(coherence,ramp(projected/7));
   }
   const transmission=coherence*ramp((windLayers.at(-1).height-top)/1800);
   forcing.wave={frequency,transmission,stability:ramp((frequency-.003)/.009)*ramp(alignment/.8),
    wind:{x:(x+u)/2,z:(z+v)/2}};
  }
 }
 // Dry ground heating proxy. A humid, shallow mixed layer or strong
 // differential advection reduces coherent plume production. Radiation
 // and local slope exposure are applied separately at each launch site.
 const cap=Math.min(inversion,surfaceOffset+1200);
 const shear=Math.hypot(...['x','z'].map(k=>interpolateLayer(windLayers,cap,k)-windLayers[0][k]));
 const factor=(.72+.28*ramp((temperature-dewPoint)/8))*
  (.6+.4*ramp((cap-surfaceOffset-200)/800))*(1-.32*ramp((shear-4)/12));
 forcing.plumeFactor=Number.isFinite(factor)?factor:1;
 forcing.heatFactor=Math.cbrt(forcing.plumeFactor);
 return forcing;
}
