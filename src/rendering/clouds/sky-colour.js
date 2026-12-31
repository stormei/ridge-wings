import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';

const smoothstep=(value,min,max)=>SmoothStep(0,1,(value-min)/(max-min));

// Palette swatches are sRGB. Blend in linear light before display conversion.
export function linearSwatch(rgb){
 const color=Color3.FromInts(rgb>>16,(rgb>>8)&255,rgb&255);
 return color.toLinearSpace(true);
}

// Regional daylight below a cloud deck. Broken skies retain strong sun
// between local cloud shadows. An extensive low deck shifts light into fill.
export function cloudDaylight(low,mid,high,depth){
 const deck=smoothstep(low,.48,1)*smoothstep(depth,0,350);
 const middle=smoothstep(mid,.3,1);
 // Under broken cloud the atlas controls the beam and scattered light
 // fills the gaps. A thick continuous deck also obscures the bright sky.
 // Let the fill become the dominant light without brightening the ground
 // as local shadow contrast fades at the overcast end of the slider.
 const direct=(1-.95*deck)*(1-.55*middle)*(1-.12*high);
 const diffuse=(1+.18*(1-direct))*(1-.47*deck)*(1-.16*middle);
 return {direct,diffuse};
}

export function skyPalette(sunHeight,landingDaylight=false){
 const daylight=smoothstep(sunHeight,-.055,.12);
 const highSun=smoothstep(sunHeight,.02,.38);
 const golden=daylight*(1-highSun);
 const blend=(night,day)=>Color3.Lerp(linearSwatch(night),linearSwatch(day),daylight);
 const horizon=blend(0x28354b,0xa9cbe2);
 const zenith=blend(0x07182b,0x176fbe),upper=blend(0x18334b,0x4b98d2);
 if(landingDaylight){
  // Clear-sky samples from the Bjorli landing photo (#6896ca, #86afda,
  // #aac5dd), converted back through the showcase's AgX output curve.
  Color3.LerpToRef(zenith,new Color3(.0648,.2222,.7896),daylight,zenith);
  Color3.LerpToRef(upper,new Color3(.1244,.3999,1.2648),daylight,upper);
  Color3.LerpToRef(horizon,new Color3(.3479,.7627,1.5604),daylight,horizon);
 }
 return {daylight,highSun,golden,zenith,upper,
  horizon,warm:linearSwatch(0xd58a62),
  ambient:blend(0x617396,0xaebfc8),fill:blend(0x607fa8,0x9bc7e4)};
}
export function horizonColour(base,warm,golden,view,sun,target=new Color3()){
 const length=Math.hypot(view.x,view.z)*Math.hypot(sun.x,sun.z);
 const alignment=length>1e-8?Math.max(0,(view.x*sun.x+view.z*sun.z)/length):0;
 Color3.LerpToRef(base,warm,golden*.58*alignment**3,target);
 return target;
}
export const directionalHorizonGLSL=`
 float sunward=max(0.,dot(normalize(d.xz+vec2(.00001)),normalize(uSun.xz+vec2(.00001))));
 vec3 horizon=mix(uHorizon,uWarmHorizon,uGolden*.58*pow(sunward,3.));
`;
