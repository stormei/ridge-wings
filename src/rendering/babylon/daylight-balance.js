import {soaringDaylight,cloudDepthLight} from './soaring-daylight.js';
import {valleyAirEnabled} from './atmosphere-profile.js';
// Relative photometry in the simulator's linear HDR working space.
// One incident-light meter for the landscape and cockpit, independent of
// camera motion, exposure history, LCDs and the number of visible sky pixels.
const luminance=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));

// Gain on the existing linear slope tint, not an exposure change. A clear
// broken sky gives a stronger key. Suppress it under a deck or in valley mist.
export function slopeContrast(direct,sunY,visibilityKm){
 const clear=clamp((visibilityKm-30)/65,0,1);
 const noon=clamp((sunY-.12)/.42,0,1);
 return direct*(1+.045*direct*noon*clear*clear*(3-2*clear));
}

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

// Shift diffuse irradiance into the beam on clear days. A horizontal
// unshadowed receiver keeps its measured power. Shadowed slopes retain
// the sky component, even when both a cloud and a ridge block the sun.
export function mountainSunlight(sun,fill,up,direct,diffuse,visibilityKm,cinematic,forest){
 const clear=clamp((visibilityKm-18)/65,0,1);
 const elevation=clamp((up-.015)/.30,0,1);
 const strength=clear*clear*(3-2*clear)*elevation*elevation*(3-2*elevation);
 // Strengthen the directional cue on clear slopes. The complementary
 // gains below keep horizontal irradiance constant in both light rigs.
 const contrast=cloudDepthLight?(cinematic?.33:.76):soaringDaylight?(cinematic?.26:.65):(cinematic?.17:.52);
 const shift=contrast*strength*clamp((direct-.25)/.75,0,1);
 const key=sun.diffuse,sky=fill.diffuse;
 if(valleyAirEnabled)warmBeam(key,sun.specular,up,direct);
 const horizontal=Math.max(0,up)*sun.intensity*luminance(key.r,key.g,key.b);
 const ambient=fill.intensity*luminance(sky.r,sky.g,sky.b);
 const share=horizontal/Math.max(.001,horizontal+ambient);
 const beamGain=1+shift*(1-share),skyGain=1-shift*share;
 sun.intensity*=beamGain;
 fill.intensity*=skyGain;
 forest.direct=direct*beamGain;
 forest.diffuse=diffuse*skyGain;
}

// The probe already accounts for extinction. Vary the colour of direct
// sunlight at grazing angles while preserving its linear luminance.
export function warmBeam(key,specular,up,direct){
 const t=clamp((up-.015)/.48,0,1);
 const warmth=(1-t*t*(3-2*t))*clamp(up/.09,0,1)*clamp(direct,0,1);
 if(warmth<=0)return;
 const before=luminance(key.r,key.g,key.b);
 const red=key.r*(1+.18*warmth),blue=key.b*(1-.24*warmth);
 const gain=before/Math.max(1e-9,luminance(red,key.g,blue));
 key.set(red*gain,key.g*gain,blue*gain);
 specular.copyFrom(key);
}
