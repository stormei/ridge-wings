import {alpineDriftsFor} from './alpine-surface.js';

// Use the same page-load profile for the terrain, sky and reflections.
export function soaringDaylightFor(search){
 return alpineDriftsFor(search)&&new URLSearchParams(search).get('scenery47')!=='0';
}
export const soaringDaylight=soaringDaylightFor(globalThis.location?.search);

// Retain the opening M47 lighting as a separate comparison.
export function cloudReliefFor(search){
 return soaringDaylightFor(search)&&new URLSearchParams(search).get('cloudRelief')!=='0';
}
export const cloudRelief=cloudReliefFor(globalThis.location?.search);

// Compare the valley silhouettes with the completed M47 cloud banks.
export function cloudSilhouetteFor(search){
 return cloudReliefFor(search)&&new URLSearchParams(search).get('cloudSilhouette')!=='0';
}
export const cloudSilhouette=cloudSilhouetteFor(globalThis.location?.search);

// Keep the silhouette pass available for matched flight comparisons.
export function cloudFineFor(search){
 return cloudSilhouetteFor(search)&&new URLSearchParams(search).get('cloudFine')!=='0';
}
export const cloudFine=cloudFineFor(globalThis.location?.search);

// Keep the fine reconstruction as the reference for photographic lighting.
export function cloudDepthLightFor(search){
 return cloudFineFor(search)&&new URLSearchParams(search).get('cloudDepthLight')!=='0';
}
export const cloudDepthLight=cloudDepthLightFor(globalThis.location?.search);

// Keep the M47 density path available for matched comparisons.
export const parcelClouds=cloudDepthLight&&new URLSearchParams(globalThis.location?.search).get('scenery48')!=='0';

// Optical changes only. Keep the M48 parcel field independent of this switch.
export const cloudOptics=parcelClouds&&new URLSearchParams(globalThis.location?.search).get('scenery49')!=='0';
export const summerSky=cloudOptics&&new URLSearchParams(globalThis.location?.search).get('summerSky')!=='0';

// Parcel geometry is independent of the optional M49 colour grading.
export const thermalCrowns=parcelClouds&&new URLSearchParams(globalThis.location?.search).get('scenery50')!=='0';

// Preserve M50 for optical comparisons on the same moving parcel field.
export const ridgeClouds=thermalCrowns&&new URLSearchParams(globalThis.location?.search).get('scenery51')!=='0';

export const cloudLifecycle=ridgeClouds&&new URLSearchParams(globalThis.location?.search).get('scenery52')!=='0';

const banksParams=new URLSearchParams(globalThis.location?.search);
export const variedBanks=cloudLifecycle&&banksParams.get('scenery57')!=='0'&&banksParams.get('cloudBanks')!=='0';

// Opt in until the valley lighting passes the frame pacing check.
export const valleyDaylight=summerSky&&cloudLifecycle&&new URLSearchParams(globalThis.location?.search).get('scenery53')==='1';

export const ledgeVegetation=valleyDaylight&&new URLSearchParams(globalThis.location?.search).get('ledgeVegetation')!=='0';

export const cloudVolumes=variedBanks&&banksParams.get('scenery58')==='1';

// Keep explicit historical comparisons on their original shader and guide.
export const thermalWeather=variedBanks&&!banksParams.has('scenery58')&&
 !banksParams.has('scenery57')&&banksParams.get('scenery59')!=='0';
