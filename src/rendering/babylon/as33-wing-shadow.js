import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShadowDepthWrapper} from '@babylonjs/core/Materials/shadowDepthWrapper.js';

// The colour and depth passes must bend rotated control attachments in
// the same model frame. The colour shader also uses span, tip and t for normals.
export const wingPositionWGSL=`
   var rest=uniforms.meToModel*vec4f(positionUpdated,1.);
   let span=uniforms.meTips.z-.32;
   let t=clamp((abs(rest.x)-.32)/span,0.,1.);
   let tip=select(uniforms.meTips.y,uniforms.meTips.x,rest.x<0.);
   rest.y+=tip*t*t*(3.-t)/2.;
   positionUpdated=(uniforms.meToLocal*rest).xyz;`;

function flexOf(source){
 const flex=source?.userData?.wingFlex;
 if(!flex||!source.isMeshStandardMaterial||source.transparent||source.alphaTest||
    source.displacementMap||source.wireframe||source.pilotGrain)return;
 return flex;
}

// The normal visibility sphere includes a metre of wing travel. For the
// small cockpit map test the actual box plus all possible offsets at the
// current tip deflections. The bend function lies between 0 and the tip.
export function wingInSky(object,frustum){
 const flex=flexOf(object?.material);
 if(!flex||!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.morphTargetInfluences)return true;
 const g=object.geometry;
 if(!g?.attributes.position||g.attributes.position.version)return true;
 if(!g.boundingBox)g.computeBoundingBox();
 const {min,max}=g.boundingBox,w=object.matrixWorld.elements;
 const v=flex.flexToLocal.value.elements,tips=flex.flexTips.value;
 for(const {normal:{x,y,z},constant} of frustum.planes){
  const a=x*w[0]+y*w[1]+z*w[2],b=x*w[4]+y*w[5]+z*w[6],c=x*w[8]+y*w[9]+z*w[10];
  const d=x*w[12]+y*w[13]+z*w[14]+constant;
  const up=a*v[4]+b*v[5]+c*v[6];
  const support=a*(a<0?min.x:max.x)+b*(b<0?min.y:max.y)+c*(c<0?min.z:max.z);
  if(d+support+Math.max(0,up*tips.x,up*tips.y)<-.02)return false;
 }
 return true;
}

const vertexSource=`
attribute position:vec3f;
uniform world:mat4x4f;
uniform viewProjection:mat4x4f;
uniform meToModel:mat4x4f;
uniform meToLocal:mat4x4f;
uniform meTips:vec4f;
uniform biasAndScaleSM:vec3f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 var positionUpdated=vertexInputs.position;
 ${wingPositionWGSL}
 let worldPos=uniforms.world*vec4f(positionUpdated,1.);
 vertexOutputs.position=uniforms.viewProjection*worldPos;
 // Match Babylon's reverse-Z PCF writer on WebGPU. Receiver normal
 // bias is applied separately by the aircraft colour shader.
 vertexOutputs.position.z-=uniforms.biasAndScaleSM.x*vertexOutputs.position.w*.5;
}`;
const fragmentSource=`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 fragmentOutputs.color=vec4f(0.);
}`;

// Each original PBR flex material owns a separate shadow effect cache.
// Keep one position-only effect for both aircraft lights, with only winding and
// the live bend uniforms varying between solid wing and brake parts.
export function createWingShadowDepth(scene){
 const poses=new WeakMap(),materials=new Map();
 const toModel=Matrix.Identity(),toLocal=Matrix.Identity();
 let base,wrapper;
 function init(){
  base=new ShaderMaterial('Me wing shadow depth',scene,{vertexSource,fragmentSource},{
   shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],
   uniforms:['world','viewProjection','meToModel','meToLocal','meTips','biasAndScaleSM']
  });
  wrapper=new ShadowDepthWrapper(base,scene,{standalone:true,doNotInjectCode:true});
  base.onBindObservable.add(mesh=>{
   const flex=poses.get(mesh),tips=flex.flexTips.value;
   const effect=base.getEffect();
   Matrix.FromArrayToRef(flex.flexToModel.value.elements,0,toModel);
   Matrix.FromArrayToRef(flex.flexToLocal.value.elements,0,toLocal);
   effect.setMatrix('meToModel',toModel);
   effect.setMatrix('meToLocal',toLocal);
   effect.setFloat4('meTips',tips.x,tips.y,flex.flexSpan.value,0);
  });
 }
 function material(mesh,source){
  const flex=flexOf(source),colour=mesh.material;
  if(!flex||!colour.shadowDepthWrapper||mesh.skeleton||mesh.hasThinInstances||mesh.morphTargetManager)return;
  poses.set(mesh,flex);
  const side=source.side;
  let m=materials.get(side);
  if(!m){
   if(!base)init();
   m=new Material('Me wing shadow side '+side,scene);
   m.backFaceCulling=colour.backFaceCulling;
   m.cullBackFaces=colour.cullBackFaces;
   m.shadowDepthWrapper=wrapper;
   materials.set(side,m);
  }
  return m;
 }
 return {material,dispose(){
  for(const m of materials.values())m.dispose();
  materials.clear();
  wrapper?.dispose();
  base?.dispose();
 }};
}
