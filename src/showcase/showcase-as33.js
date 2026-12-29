import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {smoothstep} from '../scenery/airfield/ground.js';

export const ELECTRIC_SHOWCASE_DURATION=24;

// Show the full authored 12-second deployment, then hold powered flight
// through the cut. The showcase never stops or retracts the powerplant.
export function electricShowcaseCue(seconds){
 return {extended:seconds>=1.5,throttle:seconds>=14?1:0};
}

export function showcaseAircraft(chapter){
 return chapter.aircraft??([1,7,9,10,11].includes(chapter.index)?'as33':'arcus');
}

// All points are in the flight frame (+Z forward), clear of the wing and disc.
export function electricShowcaseFrame(progress){
 const t=Clamp(progress,0,1),u=t*t*t*(t*(6*t-15)+10);
 return {position:new Vector3(6.5+u*2.5,3.4+u*.8,-4+u*2),target:new Vector3(0,.9,-.7)};
}

export function formationShowcaseFrame(arcus,as33,progress,aspect=16/9){
 const center=Vector3.Center(arcus.position,as33.position);
 const h=arcus.userData.showcaseHeading??0,u=smoothstep(progress,0,1);
 const right=new Vector3(Math.cos(h),0,Math.sin(h));
 const forward=new Vector3(Math.sin(h),0,-Math.cos(h));
 const offset=right.scale(36+8*u).add(forward.scale(42-10*u)).add(new Vector3(0,16,0));
 const radius=Vector3.Distance(arcus.position,as33.position)/2+11;
 const halfFov=Math.atan(Math.tan(25*Math.PI/180)*Math.min(1,aspect));
 offset.scaleInPlace(Math.max(1,radius/Math.sin(halfFov)*1.08/offset.length()));
 return {position:center.clone().add(offset),target:center};
}

// glTF names are sanitized by GLTFLoader; only the major tooling surfaces
// participate, leaving tiny cockpit fittings out of the topology reveal.
export function as33RevealSurface(mesh){
 return /^(?:Fuselage_|Fin_[•_]|Rudder_[•_]|Elevator_[•_]|Canopy_[•_]|(?:Port|Starboard)_(?:fixed_root_fairing|(?:Inner|Outer)_panel|Flap_[•_]|(?:Inboard|Outer)_aileron_[•_]|Winglet_[•_]|stabilizer(?:$|_tip)))/i.test(mesh.name)||mesh.userData.as33Glass===true;
}
