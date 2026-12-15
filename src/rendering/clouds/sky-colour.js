import * as THREE from 'three';

// Regional daylight below a cloud deck. Broken skies retain strong sun
// between local cloud shadows. An extensive low deck shifts light into fill.
export function cloudDaylight(low,mid,high,depth){
 const deck=THREE.MathUtils.smoothstep(low,.48,1)*THREE.MathUtils.smoothstep(depth,0,350);
 const middle=THREE.MathUtils.smoothstep(mid,.3,1);
 const transmission=(1-.77*deck)*(1-.42*middle)*(1-.12*high);
 return {direct:transmission,diffuse:1+.27*(1-transmission)};
}

export function skyPalette(sunHeight,landingDaylight=false){
 const daylight=THREE.MathUtils.smoothstep(sunHeight,-.055,.12);
 const highSun=THREE.MathUtils.smoothstep(sunHeight,.02,.38);
 const golden=daylight*(1-highSun);
 const blend=(night,day)=>new THREE.Color(night).lerp(new THREE.Color(day),daylight);
 const horizon=blend(0x28354b,0xa9cbe2);
 const zenith=blend(0x07182b,0x176fbe),upper=blend(0x18334b,0x4b98d2);
 if(landingDaylight){
  // Clear-sky samples from the Bjorli landing photo (#6896ca, #86afda,
  // #aac5dd), converted back through the showcase's AgX output curve.
  zenith.lerp(new THREE.Color(.0648,.2222,.7896),daylight);
  upper.lerp(new THREE.Color(.1244,.3999,1.2648),daylight);
  horizon.lerp(new THREE.Color(.3479,.7627,1.5604),daylight);
 }
 return {daylight,highSun,golden,zenith,upper,
  horizon,warm:new THREE.Color(0xd58a62),
  ambient:blend(0x617396,0xaebfc8),fill:blend(0x607fa8,0x9bc7e4)};
}
export function horizonColour(base,warm,golden,view,sun,target=new THREE.Color()){
 const length=Math.hypot(view.x,view.z)*Math.hypot(sun.x,sun.z);
 const alignment=length>1e-8?Math.max(0,(view.x*sun.x+view.z*sun.z)/length):0;
 return target.copy(base).lerp(warm,golden*.58*alignment**3);
}
export const directionalHorizonGLSL=`
 float sunward=max(0.,dot(normalize(d.xz+vec2(.00001)),normalize(uSun.xz+vec2(.00001))));
 vec3 horizon=mix(uHorizon,uWarmHorizon,uGolden*.58*pow(sunward,3.));
`;
