import {thermalCore} from '../src/atmosphere/thermal-core.js';
import {createVariometer} from '../src/flight/variometer.js';

const rad=Math.PI/180, feet=.3048;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

// Repeatable pilot inputs for the weather flight tests. The still-air case
// holds bank and speed; the thermal case steers toward an air-relative orbit.
export function createThermalPilot({bankDeg=30,speedKts=51,thermal=false,windMps=4},get,dt){
 const vario=createVariometer();
 vario.reset({altitudeM:get('position/h-sl-ft')*feet,tasMps:get('velocities/vt-fps')*feet,verticalMps:0});
 const position={x:0,z:0};
 const heading=get('attitude/psi-rad');
 const airspeed=get('velocities/vt-fps')*feet;
 const radius=airspeed**2/(9.81*Math.tan(bankDeg*rad));
 const center={x:Math.sin(heading)*190+Math.cos(heading)*radius*1.35,z:-Math.cos(heading)*190+Math.sin(heading)*radius*1.35};
 const initialPitch=get('attitude/theta-rad');
 let speedTrim=0,coreDistance=0,airUp=0;
 return {
  commands(t,neutral){
   const dx=position.x-center.x-(thermal?windMps*t:0),dz=position.z-center.z;
   coreDistance=Math.hypot(dx,dz);
   airUp=thermal?4.5*thermalCore(dx/140,dz/140,t/95):0;
   const bank=get('attitude/phi-rad'),speed=get('velocities/vc-kts'),error=speed-speedKts;
   const wantedHeading=Math.atan2(dx,-dz)+Math.PI/2+clamp((coreDistance-radius)/radius,-.7,1.05);
   const bankCommand=thermal?clamp(bankDeg*rad+wrap(wantedHeading-get('attitude/psi-rad'))*.85,-10*rad,48*rad):bankDeg*rad;
   speedTrim=clamp(speedTrim+error*dt*.0008,-.15,.15);
   const targetPitch=initialPitch+clamp(error*.85*rad,-.22,.22)+speedTrim;
   return {
    'fcs/aileron-cmd-norm':clamp((bankCommand-bank)*1.8-get('velocities/p-rad_sec')*.68,-.65,.65),
    'fcs/rudder-cmd-norm':clamp(-get('aero/beta-rad')*6,-.3,.3),
    'fcs/elevator-cmd-norm':clamp(neutral-(targetPitch-get('attitude/theta-rad'))*4.2-.14*(1-Math.cos(bank))+get('velocities/q-rad_sec')*1.35,-.9,.45),
    'atmosphere/wind-east-fps':thermal?windMps/feet:0,
    'atmosphere/wind-down-fps':-airUp/feet
   };
  },
  step(){
   position.x+=get('velocities/v-east-fps')*feet*dt;
   position.z-=get('velocities/v-north-fps')*feet*dt;
   const {electronic}=vario.update({altitudeM:get('position/h-sl-ft')*feet,tasMps:get('velocities/vt-fps')*feet,dt});
   return {bank:get('attitude/phi-rad')/rad,beta:get('aero/beta-deg'),load:get('accelerations/Nz'),coreDistance,airUp,vario:electronic};
  }
 };
}
