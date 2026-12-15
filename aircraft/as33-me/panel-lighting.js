import {MathUtils} from 'three';

// The weather multiplier already raises diffuse flux under a thick deck.
// Transfer some of the directional light to the hemisphere, where the
// cabin's baked sky access and diffuse return can shape it.
export function as33MePanelLighting(cockpit,base,direct=1){
 if(!cockpit)return base;
 const deck=1-MathUtils.smoothstep(direct,.06,.96);
 return {...base,fill:.032,bounce:.052,ambient:.082+.52*deck,diffuse:.038+.14*deck,
  sky:1.84-1.56*deck,canopyBounce:.16-.09*deck,
  shadowRadius:2.85+4.35*deck,shadowStrength:.86-.76*deck};
}

// Exposure compensation in stops, relative to the bright Bjorli daylight
// rig (sun + hemisphere ≈ 4). Looking down into the panel opens the eye
// gradually. The same exposure still applies to the scene beyond the glass.
export function as33MeEyeExposure(current,dt,{gazeY,fov,sunDot,exterior}){
 const halfField=Math.sin(MathUtils.degToRad(fov)*.5);
 const sky=MathUtils.smoothstep(gazeY,-halfField,halfField);
 const meter=MathUtils.clamp(exterior/4,.25,1.5);
 const glare=MathUtils.smoothstep(sunDot,.90,1)*Math.min(1,meter);
 const ev=MathUtils.clamp(.16-.26*sky-.055*Math.log2(meter)-.055*glare,-.15,.22);
 const target=2**ev;
 const response=1-Math.exp(-MathUtils.clamp(dt,0,.1)/(target<current ? .35 : 1.1));
 return MathUtils.lerp(current,target,response);
}

export function configureAS33MePanelShadow(light){
 light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-.58,right:.58,top:.58,bottom:-.58,near:6.6,far:9.4});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.bias=-.000008;
 light.shadow.normalBias=.00010;
 const clear=as33MePanelLighting(true,{});
 light.shadow.radius=clear.shadowRadius;
 light.shadow.intensity=clear.shadowStrength;
}
