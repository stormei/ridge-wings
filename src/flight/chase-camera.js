import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Smooth the orbit, not world-space translation: the aircraft and camera must
// move together, especially when the camera is only a few metres away.
export function createChaseCamera(){
 let initialized=false,azimuth=0,elevation=0;
 const target=new Vector3(),offset=new Vector3();
 return {
  reset(){initialized=false},
  update(camera,{position,heading,orbitYaw,orbitPitch,distance,dt,dragging=false}){
   const desiredAzimuth=Math.PI-heading-orbitYaw;
   if(!initialized){azimuth=desiredAzimuth;elevation=orbitPitch;initialized=true}
   const close=1-Math.min(1,Math.max(0,(distance-5)/25));
   const response=1-Math.exp(-Math.max(0,dt)*(dragging?14:5+7*close));
   azimuth+=Math.atan2(Math.sin(desiredAzimuth-azimuth),Math.cos(desiredAzimuth-azimuth))*response;
   elevation+=(orbitPitch-elevation)*response;
   const horizontal=Math.cos(elevation)*distance;
   offset.set(-Math.sin(azimuth)*horizontal,Math.sin(elevation)*distance,-Math.cos(azimuth)*horizontal);
   camera.position.set(position.x+offset.x,position.y+offset.y,position.z+offset.z);
   target.set(position.x,position.y+.8,position.z);
   // Heading-only follow: pitch/bank remain visible on the aircraft, without
   // tilting the spectator's horizon or swinging the camera through turbulence.
   camera.up.set(0,1,0);
   camera.lookAt(target.x,target.y,target.z);
  }
 };
}
