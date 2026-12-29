import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';
export const MOLDE_SHOWCASE_SITE={lat:62.72,lon:7.16};
// Just west of ENML, over the water rather than over the runway.
export const MOLDE_FLIGHT_START={lat:62.737,lon:7.235,altitude:2550*.3048,heading:Math.PI/2};
export function moldeFlightOrigin(){
 const p=MOLDE_FLIGHT_START;
 return new Vector3((p.lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),p.altitude-SHOWCASE_SITE.elevationM,(SHOWCASE_SITE.lat-p.lat)*111320);
}
// One continuous crane/pullback: no mid-shot cut or fade.
export function moldeShotFade(){return 0;}
export function moldeFlybyFrame(seconds,duration=34,position=null){
 const u=Clamp(seconds/(Number.isFinite(duration)?duration:34),0,1);
 const ease=u*u*u*(u*(u*6-15)+10);
 const aircraft=position?.clone()??moldeFlightOrigin().add(new Vector3(seconds*28,0,0));
 // North side, below the cockpit, looking south at the panorama.
 const offset=new Vector3(5+13*ease,-1.8+69.8*ease,-22-40*ease);
 return {aircraft,camera:aircraft.clone().add(offset),heading:MOLDE_FLIGHT_START.heading,bank:0};
}
export function applyMoldeFlyby(seconds,camera,hero,duration){
 const shot=moldeFlybyFrame(seconds,duration,hero?.position);
 camera.up.set(0,1,0);camera.position.copyFrom(shot.camera);camera.lookAt(shot.aircraft);
 // Aircraft pose belongs exclusively to the trimmed JSBSim controller.
}

export function applyMoldeWaterPanorama(seconds,camera,high=false,traffic=null){
 const scale=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 camera.up.set(0,1,0);
 if(high){
  // Look west-southwest along open water, with the horizon in the upper frame.
  const x=(7.109-SHOWCASE_SITE.lon)*scale+seconds*5;
  const z=(SHOWCASE_SITE.lat-62.710)*111320+seconds*2;
  camera.position.set(x,575+seconds*1.5,z);
  camera.lookAt(x-1240,0,z+500);
  return;
 }
 if(traffic?.ferry){
  const {x,z}=traffic.ferry;
  camera.position.set(x+140-seconds*2,40,z-160);
  camera.lookAt(x,5,z+15);
  return;
 }
 const x=(7.095-SHOWCASE_SITE.lon)*scale+seconds*17;
 const z=(SHOWCASE_SITE.lat-62.705)*111320+seconds*5;
 camera.position.set(x,64+seconds*.45,z);
 camera.lookAt(x+1450-seconds*15,camera.position.y-180,z+5400);
}

// A coordinated right turn from inland of Seilet, crossing the stadium frontage.
const entryHeading=68*Math.PI/180;
const turnAngle=48*Math.PI/180;
const turnRadius=590;
const waterfrontSpeed=turnRadius*turnAngle/12;
const waterfrontBank=Math.atan(waterfrontSpeed**2/(9.81*turnRadius));

export function placeMoldeWaterfrontGlider(plane,progress){
 const heading=entryHeading+turnAngle*progress;
 const eastScale=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const x=(7.136-SHOWCASE_SITE.lon)*eastScale+turnRadius*(Math.cos(entryHeading)-Math.cos(heading));
 const z=(SHOWCASE_SITE.lat-62.7365)*111320+turnRadius*(Math.sin(entryHeading)-Math.sin(heading));
 plane.position.set(x,400-8*progress,z);
 Quaternion.RotationYawPitchRollToRef(Math.PI-heading,-.015,waterfrontBank,plane.quaternion);
 return heading;
}
