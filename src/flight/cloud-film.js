import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {atmosphericCloudLayer} from '../atmosphere/atmosphere-profile.js';

export const cloudFilmSeconds=20;
const base=atmosphericCloudLayer('strong',1600).base;
export const cloudFilmWeather={
 'atmosphere-model':'strong','cloud-cover':60,
 'wind-speed-setting':8,'turbulence-setting':40,'lift-guide-setting':'off',
 'place-names-setting':'off','time-of-day':15,'condition-date':'2026-07-15'
};
// Game coordinates are metres east, above the airport datum and south.
export const cloudFilmStart={x:-620,y:base+36,z:-265,headingDeg:120};
// A localized condensation guide, rendered by the normal game cloud field.
export const cloudBank={x:-120,z:445,cloud:1,cloudDevelopment:1,cloudRadius:740};
function ease(t,start,end){
 const x=clamp((t-start)/(end-start),0,1);
 return x*x*x*(x*(x*6-15)+10);
}
function pulse(t,start,width){
 const u=(t-start)/width;
 return u>0&&u<1?Math.sin(Math.PI*u)**2:0;
}

// Air velocities in m/s, added to the local weather before the JSBSim step.
export function cloudGust(t){
 return {
  up:3.2*pulse(t,6,2.5)-2.8*pulse(t,9,2.7)+2.2*pulse(t,12.5,2.4),
  east:1.45*pulse(t,7,1.8)-1.7*pulse(t,10,2.3)+.95*pulse(t,13,1.7)
 };
}

export function cloudPilot(t,get,trim,speedKts){
 const bank=.46*ease(t,0,5)-.64*ease(t,12,18);
 const speedError=get('velocities/vc-kts')-speedKts;
 return {
  aileron:clamp(.8*(bank-get('attitude/phi-rad'))-.8*get('velocities/p-rad_sec'),-.35,.35),
  elevator:clamp(trim+1.4*(get('attitude/theta-rad')-.059)-.012*speedError+.85*get('velocities/q-rad_sec'),-.55,.55),
  rudder:clamp(-.5*get('aero/beta-rad')-.12*get('velocities/r-rad_sec'),-.2,.2)
 };
}

export const cloudCockpit=t=>t>=3.5&&t<16;
export function frameCloudFilm(t,camera,aircraft,reduced){
 if(cloudCockpit(t)){
  // Keep the game's pilot eye, head motion and instrument perspective.
  if(!reduced){
   const bump=ease(t,5,7)*(1-ease(t,14,16));
   camera.rotateX(.072+.006*bump*Math.sin(t*10.7));
   camera.rotateZ(.008*bump*Math.sin(t*8.4));
   camera.rotateY(-.26*ease(t,11,15));
  }
  return;
 }
 const opening=t<3.5,u=opening?t/3.5:(t-16)/4;
 const target=aircraft.position;
 if(opening)camera.position.set(-11+u*2,-.7+u,-5+4*u);
 else camera.position.set(8+9*u,-1.8+3*u,11+10*u);
 aircraft.updateWorldMatrix(true,false);
 const {x,y,z}=camera.position,m=aircraft.matrixWorld.elements;
 camera.position.set(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]);
 camera.up.set(0,1,0);
 camera.lookAt(target.x,target.y,target.z);
}
