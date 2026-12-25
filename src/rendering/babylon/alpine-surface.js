import {valleyAirFor} from './atmosphere-profile.js';

// Compile alongside the matching M42 geology and M44 lighting variants.
export function alpineSurfaceFor(search){
 return valleyAirFor(search)&&new URLSearchParams(search).get('scenery45')!=='0';
}
export const alpineSurface=alpineSurfaceFor(globalThis.location?.search);

export function alpineDriftsFor(search){
 return alpineSurfaceFor(search)&&new URLSearchParams(search).get('alpineDrifts')!=='0';
}
export const alpineDrifts=alpineDriftsFor(globalThis.location?.search);
