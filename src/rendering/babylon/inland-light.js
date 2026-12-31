// World-space direct illumination for Bjorli's free water surfaces.
// Reuse the terrain passes. Reflected radiance already contains lighting.
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {dynamicSun} from './atmosphere-profile.js';
import {ridgeWGSL} from './ridge-light.js';
import {groundTransmissionWGSL} from './cloud-shadow.js';
import {sceneryShadowWGSL} from './scenery-shadows.js';

export const valleyLightWGSL=`
uniform shadowNear:mat4x4f;
uniform shadowFar:mat4x4f;
uniform groundEye:vec4f;
uniform shadowParams:vec4f;
uniform cloudSolar:vec4f;
${ridgeWGSL(dynamicSun)}
${groundTransmissionWGSL}
`;
export const waterShadowWGSL=`
uniform sceneryNear:mat4x4f;
uniform sceneryFar:mat4x4f;
uniform sceneryEye:vec4f;
${sceneryShadowWGSL}
`;

export function bindInlandLight(material,field,shadows){
 const scene=material.getScene();
 const eye=new Vector4();
 if(shadows){
  material.options.samplers.push('sceneryNearDepth','sceneryFarDepth');
  material.onBindObservable.add(mesh=>{
   const effect=mesh.subMeshes[0].effect;
   effect.setDepthStencilTexture('sceneryNearDepth',shadows.near.target);
   effect.setDepthStencilTexture('sceneryFarDepth',shadows.far.target);
  });
 }
 // The cloud atlas rotates after the environment tick. Keep the matrices
 // and the sampled textures from the same frame, including camera cuts.
 const observer=scene.onBeforeRenderObservable.add(()=>{
  field.ridge.bind(material);
  if(field.atlas)material.setTexture('cloudAtlas',field.atlas)
    .setMatrix('shadowNear',field.matrices[0]).setMatrix('shadowFar',field.matrices[1])
    .setVector4('cloudSolar',field.solar).setVector4('shadowParams',field.params).setVector4('groundEye',field.groundEye);
  if(shadows){
   const {near,far,eye:p,power}=shadows;
   material.setMatrix('sceneryNear',near.projection).setMatrix('sceneryFar',far.projection)
    .setVector4('sceneryEye',eye.set(p.x,p.y,p.z,power));
  }
 });
 material.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
}
