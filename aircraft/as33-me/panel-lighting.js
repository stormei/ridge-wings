import {Clamp,Lerp,SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';
const smoothstep=(x,a,b)=>SmoothStep(0,1,(x-a)/(b-a));

// The weather multiplier already raises diffuse flux under a thick deck.
// Transfer some of the directional light to the hemisphere, where the
// cabin's baked sky access and diffuse return can shape it.
export function as33MePanelLighting(cockpit,base,direct=1){
 if(!cockpit)return base;
 const deck=1-smoothstep(direct,.06,.96);
 // A point source near the pilot reflects as a fixed warm spot above
 // the radio. Route its share through the shadowed canopy opening.
 const canopy=.16-.09*deck;
 const spread=.60*canopy;
 return {...base,fill:.032,bounce:.052+.32*spread,ambient:.082+.52*deck+.42*spread,
  diffuse:.038+.14*deck+.26*spread,sky:1.84-1.56*deck+(canopy-spread),canopyBounce:0,
  shadowRadius:2.85+4.35*deck,shadowStrength:.86-.76*deck};
}

// Blend the open-sky irradiance direction with the aircraft-fixed
// canopy aperture. The same vector drives the light and caster frustum.
export function orientPanelSky(direction,aperture,sky,direct){
 const clear=smoothstep(direct,.06,.96);
 const t=.68-.22*clear,w=.72+.24*clear;
 return direction.set(Lerp(direction.x,sky.x,t)+aperture.x*w,
  Lerp(direction.y,sky.y,t)+aperture.y*w,Lerp(direction.z,sky.z,t)+aperture.z*w);
}

// Exposure compensation in stops, relative to the bright Bjorli daylight
// rig (sun + hemisphere ≈ 4). Looking down into the panel opens the eye
// gradually. The same exposure still applies to the scene beyond the glass.
export function as33MeEyeExposure(current,dt,{gazeY,fov,sunDot,exterior}){
 const halfField=Math.sin((fov*Math.PI/180)*.5);
 // Integrate the circular metering field above the horizon. The
 // relative weights below include the nose and glare shield.
 const y=Clamp(gazeY/Math.max(.001,halfField),-1,1);
 const sky=.5+(Math.asin(y)+y*Math.sqrt(1-y*y))/Math.PI;
 const meter=Clamp(exterior/4,.25,1.5);
 const glare=smoothstep(sunDot,.90,1)*Math.min(1,meter);
 // Meter sky and shaded panel in linear light before converting to
 // stops. A narrow view down at the instruments adapts more strongly.
 const cabin=1-sky;
 // Bright exterior light spilling around the coaming limits how far
 // the eye opens when the field still includes sky.
 const spill=4*cabin*sky*smoothstep(meter,.48,1.45);
 const adapted=.65*cabin+1.26*sky+.105*spill;
 const ev=Clamp(-.32*Math.log2(adapted)-.094*Math.log2(meter)-.093*glare,-.14,.216);
 const target=2**ev;
 const response=1-Math.exp(-Clamp(dt,0,.1)/(target<current ? .28 : .86));
 return Lerp(current,target,response);
}

export function configureAS33MePanelShadow(light){
 light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-.58,right:.58,top:.58,bottom:-.58,near:6.6,far:9.4});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.bias=-.000008;
 light.shadow.normalBias=.000083;
 const clear=as33MePanelLighting(true,{});
 light.shadow.radius=clear.shadowRadius;
 light.shadow.intensity=clear.shadowStrength;
}
