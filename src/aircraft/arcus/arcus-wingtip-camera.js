import {Vector3} from 'three';

const target=new Vector3();
export const wingtipFov=58;

// Off the aft side of the starboard tip. Both the mount and its sightline
// follow the airframe, including roll, with room for the flexing winglet.
export function frameArcusWingtip(camera,aircraft,flexMetres=0){
 camera.position.set(10.6,2.15+flexMetres,-.95);
 aircraft.localToWorld(camera.position);
 target.set(0,-1.55,-.35);
 aircraft.localToWorld(target);
 aircraft.getWorldQuaternion(camera.quaternion);
 camera.up.set(0,1,0).applyQuaternion(camera.quaternion);
 camera.lookAt(target);
}
