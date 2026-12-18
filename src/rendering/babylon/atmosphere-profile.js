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
