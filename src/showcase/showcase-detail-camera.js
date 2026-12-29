import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

const ease=t=>{t=Clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};
// Camera-only shots, measured in the aircraft's local metre frame (+Z forward).
// Keep the lens above the wing and outside the closed canopy throughout.
export function detailCameraFrame(eye,progress,{arcus=false}={}){
 const shots=[
  {offset:[5.8,2.1,5.2],aim:[0,-.15,0]},
  {offset:[3.2,1.05,2.1],aim:[0,-.12,-.2]},
  {offset:[3.8,2.6,-1.7],aim:[0,-.45,arcus?-1.1:-.4]},
  {offset:[8.2,1.8,-3.4],aim:[arcus?2.8:2,-.55,-1.3]},
  {offset:[17,5,12],aim:[0,-.35,-1]}
 ];
 const t=Clamp(progress,0,1)*(shots.length-1),i=Math.min(shots.length-2,Math.floor(t)),u=ease(t-i);
 const vector=(key)=>Vector3.Lerp(Vector3.FromArray(shots[i][key]),Vector3.FromArray(shots[i+1][key]),u).add(eye);
 return {position:vector('offset'),target:vector('aim')};
}
