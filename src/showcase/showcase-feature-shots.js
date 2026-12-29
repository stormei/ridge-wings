import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {smoothstep} from '../scenery/airfield/ground.js';
const ease=(t,a,b)=>smoothstep(t,a,b);
export function sunsetFrame(position,sunDirection,progress){
 const u=ease(progress,0,1),sun=sunDirection.clone().normalize();
 const right=Vector3.Cross(sun,new Vector3(0,1,0)).normalize();
 // Cross the actual solar disk before the closing title fades the scene.
 // The HDR visibility probe lets the airframe interrupt the lens flare.
 const crossing=ease(progress,0,.65);
 const angle=-.32+.64*crossing,radius=40+6*u;
 const up=Vector3.Cross(right,sun).normalize();
 const camera=position.clone().add(sun.scale(-radius*Math.cos(angle)))
  .add(right.scale(radius*Math.sin(angle))).add(up.scale(2*Math.sin(angle)));
 // A restrained pan carries the sun across the optical centre, activating
 // the existing off-axis lens ghosts rather than adding artificial flashes.
 const target=position.clone().add(sun.scale(70)).add(right.scale(10-20*crossing));
 target.y+=2;
 return {camera,target};
}

// Authored sub-shots stay inside existing chapters and the music timeline.
export function fjordRevealOffset(seconds,heading){
 const u=ease(seconds,0,16);
 const angle=heading+.95+.25*u;
 const distance=11+21*u;
 return new Vector3(-Math.sin(angle)*distance,2.5+10*u,Math.cos(angle)*distance);
}
export function cloudEmergenceOffset(progress){
 const u=ease(progress,0,1);
 // Tight three-quarter portrait: a small arc reveals the canopy and wing
 // finish without turning this into another wide landscape orbit.
 const angle=-1.05+.42*u;
 return new Vector3(Math.sin(angle)*(24+8*u),4+7*u,Math.cos(angle)*(24+8*u));
}
export function crossingGliderPose(seconds){
 const x=-95+11*seconds,z=65-2*seconds;
 return {offset:new Vector3(x,18,z),heading:Math.atan2(11,2),bank:-.22};
}
