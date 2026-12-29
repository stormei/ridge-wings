import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';

// A cockpit shadow texel is about a millimetre wide. Compose each transform
// before uploading to the GPU. Use Babylon's high-precision matrix mode when
// drawing a distant airframe without origin rebasing.
export function shadowCoordinates(world,eye,shadow,worldToEye,eyeToShadow){
 world.multiplyToRef(eye.getViewMatrix(),worldToEye);
 eye.getWorldMatrix().multiplyToRef(shadow,eyeToShadow);
}

class CabinShadows extends MaterialPluginBase {
 getClassName(){return 'CabinShadows';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getUniforms(){
  return {ubo:[{name:'cabinActive',size:1,type:'float'},{name:'cabinView',size:16,type:'mat4'},
   ...this.maps.map((_,i)=>({name:'cabinShadow'+i,size:16,type:'mat4'}))]};
 }
 bindForSubMesh(buffer,scene,engine,subMesh){
  const active=scene.activeCamera===this.camera;
  buffer.updateFloat('cabinActive',Number(active));
  if(!active)return;
  const mesh=subMesh.getRenderingMesh();
  this.maps.forEach((matrix,i)=>{
   const generator=mesh.lightSources[i]?.getShadowGenerator();
   if(!generator)return;
   shadowCoordinates(mesh.getWorldMatrix(),this.camera,generator.getTransformMatrix(),this.view,matrix);
   buffer.updateMatrix('cabinShadow'+i,matrix);
  });
  buffer.updateMatrix('cabinView',this.view);
 }
 getCustomCode(stage){
  if(stage!=='vertex')return null;
  const blocks=this.maps.map((_,i)=>`
   #if defined(SHADOW${i}) && !defined(SHADOWCSM${i}) && !defined(SHADOWCUBE${i})
    vertexOutputs.vPositionFromLight${i}=uniforms.cabinShadow${i}*cabinEye;
    var cabinDepth${i}=vertexOutputs.vPositionFromLight${i}.z;
    #ifdef USE_REVERSE_DEPTHBUFFER
     cabinDepth${i}=-cabinDepth${i};
    #endif
    vertexOutputs.vDepthMetric${i}=(cabinDepth${i}+light${i}.depthValues.x)/light${i}.depthValues.y;
   #endif
  `);
  return {CUSTOM_VERTEX_MAIN_END:`
   #ifdef SHADOWS
    if(uniforms.cabinActive>.5){
     let cabinEye=uniforms.cabinView*vec4f(positionUpdated,1.);
     ${blocks.join('\n')}
    }
   #endif
  `};
 }
}

export function createAircraftShadowReceivers(camera){
 const installed=new WeakSet();
 return function bind(root){
  for(const mesh of [root,...root.getChildMeshes()]){
   if(!mesh.receiveShadows)continue;
   for(const material of mesh.material?.subMaterials??[mesh.material]){
    if(!material||installed.has(material))continue;
    installed.add(material);
    const maps=Array.from({length:material.maxSimultaneousLights??4},()=>Matrix.Identity());
    Object.assign(new CabinShadows(material,'CabinShadows',211,{},true,true),{camera,maps,view:Matrix.Identity()});
   }
  }
 };
}
