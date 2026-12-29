import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {SHOWCASE_SITE} from '../../showcase/showcase-terrain.js';

// Approach the station and Tindesenter from the northwest, along the quay.
export const harbourHeading=133*Math.PI/180;
export const harbourOrigin=new Vector3(
 (7.6868-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),
 350,(SHOWCASE_SITE.lat-62.5697)*111320
);
export function frameHarbourFlyby(camera,position,progress){
 // From the fjord side the Arcus frames the roofs against the town and valley.
 const spread=Math.max(1,1/camera.aspect);
 camera.position.copyFrom(position);
 camera.position.x+=(-22+16*progress)*spread;
 camera.position.z-=(49+13*progress)*spread;
 camera.position.y+=(28+10*progress)*spread;
 camera.lookAt(position.x+3,position.y-5,position.z+7);
}
