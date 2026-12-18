// Relative photometry in the simulator's linear HDR working space.
// One incident-light meter for the landscape and cockpit, independent of
// camera motion, exposure history, LCDs and the number of visible sky pixels.
const luminance=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));

export function balanceDaylight(sun,fill,solarHeight,transmission){
 const clear=clamp(transmission,0,1);
 const level=clamp(solarHeight*8,0,1);
 // The Takram probe already contains the chromaticity of blue skylight.
 // Adapt the observer to the illuminant, preserving luminous power. A
 // diffuse deck has less chroma than clear skylight. Leave twilight alone.
 const sky=fill.diffuse;
 const Y=luminance(sky.r,sky.g,sky.b);
 const adapt=level*(.95-.23*clear);
 sky.set(sky.r+(Y-sky.r)*adapt,sky.g+(Y-sky.g)*adapt,sky.b+(Y-sky.b)*adapt);

 // The sun and the visible part of the sky share a limited daylight budget.
 // Move part of the clear-sky fill to the beam, retaining horizon colour
 // and the warm solar spectrum at low elevation.
 const key=sun.diffuse;
 const gain=level*clear;
 key.r*=1+.055*gain;
 key.b*=1-.085*gain;
 sun.specular.copyFrom(key);
 const beam=luminance(key.r,key.g,key.b)*sun.intensity;
 const horizontal=beam*Math.max(0,solarHeight);
 const diffuse=Y*fill.intensity;
 const incident=horizontal+diffuse;
 const share=horizontal/Math.max(incident,.001);
 const transfer=(.22+.17*clear)*gain;
 fill.intensity*=1-transfer*share;
 sun.intensity*=1+transfer*(1-share);
 // Opposite hemisphere is neutral soil/grass bounce. It grows with light
 // reaching the terrain. The bounded gain also works beneath a solid deck.
 const reflected=level*share;
 fill.groundColor.set(.47+.095*reflected,.43+.067*reflected,.38+.025*reflected);
 // Reference is the horizontal irradiance of our clear midday rig. Keep
 // adaptation small and let the existing eye meter handle the gaze.
 return 2**(level*clamp(.13*Math.log2(3.25/Math.max(.1,incident)),-.1,.09));
}

// The Takram upward irradiance probe gives about .065 at 1.4 km with
// a high sun. Apply a partial photopic adaptation. The cloud deck also
// converts some direct light to diffuse light, already in the weather rig.
export function apertureGain(irradiance,clear,up){
 const y=luminance(irradiance.x,irradiance.y,irradiance.z);
 const meter=clamp(y/.065,.22,1.5)**.43;
 const cover=.62+.43*clamp(clear,0,1);
 const bank=.69+.31*clamp(up,0,1);
 return clamp(meter*cover*bank,.38,1.19);
}

export function balanceCabin(hemi,key,bounce,daylight){
 // Neutral diffuse reflection from the pale cockpit liner. Mix each lobe
 // independently so the direct sun and directional shadows remain intact.
 const clear=clamp(daylight.direct,0,1);
 const desaturate=(color,amount)=>{
  const Y=luminance(color.r,color.g,color.b);
  color.set(color.r+(Y-color.r)*amount,color.g+(Y-color.g)*amount,color.b+(Y-color.b)*amount);
 };
 desaturate(hemi.diffuse,.90-.20*clear);
 desaturate(key.diffuse,.62);
 const ground=hemi.groundColor;
 desaturate(ground,.4);
 const returnLight=.08+.19*clear;
 ground.r*=1+returnLight;
 ground.g*=1+.80*returnLight;
 ground.b*=1+.38*returnLight;
 bounce.r*=1+.07*clear;
 bounce.b*=1-.055*clear;
}
