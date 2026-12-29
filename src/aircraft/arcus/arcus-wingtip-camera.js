import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';

const target=new Vector3(),rotation=Quaternion.Identity();
export const wingtipFov=58;

// Off the aft side of the starboard tip. Both the mount and its sightline
// follow the airframe, including roll, with room for the flexing winglet.
export function frameArcusWingtip(camera,aircraft,flexMetres=0){
 const q=aircraft.quaternion,p=aircraft.position;
 rotation.set(q.x,q.y,q.z,q.w);
 camera.position.set(10.6,2.15+flexMetres,-.95).applyRotationQuaternionInPlace(rotation).addInPlaceFromFloats(p.x,p.y,p.z);
 target.set(0,-1.55,-.35).applyRotationQuaternionInPlace(rotation).addInPlaceFromFloats(p.x,p.y,p.z);
 camera.up.set(0,1,0).applyRotationQuaternionInPlace(rotation);
 camera.lookAt(target);
}
