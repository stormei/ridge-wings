import {alpineRockEnabled} from '../../scenery/bjorli/alpine-rock.js';
// Choose at page load so all the pipelines (including reflected clouds
// and the sun atlas) use the same shader variant throughout a flight.
export const atmosphereProfiles=Object.freeze(['standard','high','ultra','cinematic']);
export function atmosphereTierFor(search){
 const name=new URLSearchParams(search).get('atmosphere');
 return Math.max(0,atmosphereProfiles.indexOf(name));
}
export const atmosphereTier=atmosphereTierFor(globalThis.location?.search);

// Each observation spans about one second. A resize invalidates cloud
// history, so wait for sustained pressure and leave a recovery margin.
export function atmosphereBudget(tier,localBudget){
 const cinematic=localBudget&&tier===3;
 let slow=0,fast=0;
 function reset(){slow=fast=0;}
 return {
  targetFps:cinematic?42:56,
  reset,
  cloudStep(fps){
   if(!(fps>0)){reset();return 0;}
   if(!cinematic)return fps<32?-1:fps>57?1:0;
   slow=fps<32?slow+1:0;
   fast=fps>48?fast+1:0;
   if(slow>=2){reset();return -1;}
   if(fast>=3){reset();return 1;}
   return 0;
  }
 };
}

// Compile one consistent variant for the sky, reflected view, shadow atlas
// and landscape. Never switch profiles as the aircraft crosses a tile.
export function regionalLightFor(search){
 const params=new URLSearchParams(search);
 return params.get('location')==='bjorli'&&params.get('scenery36')!=='0'&&
  !params.has('vegetationeditor')&&!params.has('watereditor');
}
export const regionalLight=regionalLightFor(globalThis.location?.search);

// Keep the M36 cloud field and its opt-out independent of the M37 colour pass.
export function norwegianDaylightFor(search){
 return regionalLightFor(search)&&new URLSearchParams(search).get('scenery37')!=='0';
}
export const norwegianDaylight=norwegianDaylightFor(globalThis.location?.search);

// Keep the M38 cloud and airlight treatment separate from camera optics.
// Older daylight comparisons retain the corresponding scattering model.
export function regionalScatteringFor(search){
 return norwegianDaylightFor(search)&&new URLSearchParams(search).get('scenery38')!=='0';
}
export const regionalScattering=regionalScatteringFor(globalThis.location?.search);

// Tie low-cloud detail to the Bjorli weather path across all cameras.
// The switch is fixed at page load, like the shared shadow pipeline.
export function regionalCloudShapeFor(search){
 return regionalScatteringFor(search)&&new URLSearchParams(search).get('scenery39')!=='0';
}
export const regionalCloudShape=regionalCloudShapeFor(globalThis.location?.search);

// Keep the opening M39 density field available for matched edge checks.
export function cloudEdgesFor(search){
 return regionalCloudShapeFor(search)&&new URLSearchParams(search).get('cloudEdges')!=='0';
}
export const cloudEdges=cloudEdgesFor(globalThis.location?.search);

// Preserve the original M39 edge comparison and all older profiles.
export function cloudBandsFor(search){
 return cloudEdgesFor(search)&&new URLSearchParams(search).get('cloudBands')!=='0';
}
export const cloudBands=cloudBandsFor(globalThis.location?.search);

// The shared weather map and all three density passes must agree at load.
export function cloudGroupsFor(search){
 return cloudBandsFor(search)&&new URLSearchParams(search).get('scenery40')!=='0';
}
export const cloudGroups=cloudGroupsFor(globalThis.location?.search);

// Keep the opening M40 field available for matched cloud comparisons.
export function cloudCrownsFor(search){
 return cloudGroupsFor(search)&&new URLSearchParams(search).get('cloudCrowns')!=='0';
}
export const cloudCrowns=cloudCrownsFor(globalThis.location?.search);

// Keep earlier Bjorli comparison profiles on their original lighting.
export function mountainDaylightFor(search){
 return cloudCrownsFor(search)&&alpineRockEnabled(search)&&new URLSearchParams(search).get('scenery43')!=='0';
}
export const mountainDaylight=mountainDaylightFor(globalThis.location?.search);

// Compare the completed profile with the opening M43 daylight pass.
export const mountainStructure=mountainDaylight&&
 new URLSearchParams(globalThis.location?.search).get('mountainStructure')!=='0';

// Keep historical lighting comparisons on the matching receiver shaders.
export function dynamicSunFor(search){
 const p=new URLSearchParams(search);
 return mountainDaylightFor(search)&&['mountainStructure','scenery44','scenery19','scenery13']
  .every(key=>p.get(key)!=='0');
}
export const dynamicSun=dynamicSunFor(globalThis.location?.search);

// Keep the opening M44 direct-light comparison independent of aerial depth.
export function valleyAirFor(search){
 return dynamicSunFor(search)&&new URLSearchParams(search).get('valleyAir')!=='0';
}
export const valleyAirEnabled=valleyAirFor(globalThis.location?.search);
