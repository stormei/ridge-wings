import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Smooth the orbit, not world-space translation: the aircraft and camera must
// move together, especially when the camera is only a few metres away.
export function createChaseCamera(){
 let initialized=false,azimuth=0,elevation=0,lift=0,jitterScale=1;
 let parked=false,restHeading=0;
 const anchor=new Vector3();
 const target=new Vector3(),offset=new Vector3();
 return {
  get jitterScale(){return jitterScale},
  reset(){initialized=false;parked=false;lift=0;jitterScale=1},
  update(camera,{position,heading,orbitYaw,orbitPitch,distance,dt,dragging=false,groundHeight,onGround=false,groundSpeed=Infinity}){
   // Wheel contact can oscillate by millimetres and slowly yaw the glider.
   // Stabilize only the orbit pivot. Keep live orbit, zoom and terrain checks.
   const stationary=onGround&&Math.abs(groundSpeed)<(parked ? .3 : .15);
   if(stationary){
    if(!parked){
     anchor.copyFrom(position);
     restHeading=heading;
    }
    // Follow slow creep continuously outside the deadband, without snapping
    // the camera back to the aircraft each time a threshold is crossed.
    const drift=Vector3.Distance(anchor,position);
    if(drift>.025)Vector3.LerpToRef(anchor,position,1-.025/drift,anchor);
    // Heading creep is cumulative under crosswind. Keep a world-fixed
    // bearing until movement resumes, then let normal orbit easing follow.
    heading=restHeading;
    position=anchor;
   }
   parked=stationary;
   const desiredAzimuth=Math.PI-heading-orbitYaw;
   if(!initialized){azimuth=desiredAzimuth;elevation=orbitPitch;initialized=true}
   const previousYaw=azimuth,previousPitch=elevation;
   const close=1-Math.min(1,Math.max(0,(distance-5)/25));
   const response=1-Math.exp(-Math.max(0,dt)*(dragging?14:5+7*close));
   azimuth+=Math.atan2(Math.sin(desiredAzimuth-azimuth),Math.cos(desiredAzimuth-azimuth))*response;
   elevation+=(orbitPitch-elevation)*response;
   // Centre the raster during a pan, including the tail after release.
   // Ease back to full temporal sampling once the orbit settles.
   const motion=Math.hypot((azimuth-previousYaw)*Math.cos(elevation),elevation-previousPitch);
   jitterScale=parked?0:Math.min(1,Math.max(0,1-motion*500),jitterScale+Math.max(0,dt)*5);
   const horizontal=Math.cos(elevation)*distance;
   offset.set(-Math.sin(azimuth)*horizontal,Math.sin(elevation)*distance,-Math.cos(azimuth)*horizontal);
   camera.position.set(position.x+offset.x,position.y+offset.y,position.z+offset.z);
   target.set(position.x,position.y+.8,position.z);
   if(groundHeight){
    // Bound the whole near plane for any orbit pitch. Sample the footprint
    // as well as the eye so a hillside cannot cut through a bottom corner.
    const eye=camera.position,half=camera.near*Math.tan(camera.fov*Math.PI/360);
    const radius=Math.hypot(camera.near,half,half*camera.aspect);
    let floor=-Infinity;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const y=groundHeight(eye.x+i*radius,eye.z+j*radius);
     if(Number.isFinite(y))floor=Math.max(floor,y);
    }
    // Immediate protection on entry, damped release over uneven ground.
    // Keep the user's pitch unchanged so an airborne orbit recovers.
    lift=Math.max(0,floor+radius+.25-eye.y,lift*Math.exp(-10*Math.max(0,dt)));
    eye.y+=lift;
   }else lift=0;
   // Heading-only follow: pitch/bank remain visible on the aircraft, without
   // tilting the spectator's horizon or swinging the camera through turbulence.
   camera.up.set(0,1,0);
   camera.lookAt(target.x,target.y,target.z);
  }
 };
}
