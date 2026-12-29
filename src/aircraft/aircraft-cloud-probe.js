import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// Native cubemap storage coordinates, NOT CubeCamera's world-space basis.
// Copying through the camera basis mirrors/rotates texels on several faces.
export function cubeStorageDirection(face,u,v){
 const s=u*2-1,t=v*2-1;
 return [[1,-t,-s],[-1,-t,s],[s,1,t],[s,-1,-t],[s,-t,1],[-s,-t,-1]][face];
}
const vertexSource=`
attribute position:vec3f;
varying uvFace:vec2f;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 vertexOutputs.position=vec4f(vertexInputs.position.xy,0.,1.);
 vertexOutputs.uvFace=vertexInputs.position.xy*.5+.5;
}`;
const direction=`
varying uvFace:vec2f;
uniform face:f32;
fn cubeLookup(uv:vec2f)->vec3f{
 let p=uv*2.-1.;
 switch i32(uniforms.face){
  case 0:{return vec3f(1.,-p.y,-p.x);}
  case 1:{return vec3f(-1.,-p.y,p.x);}
  case 2:{return vec3f(p.x,1.,p.y);}
  case 3:{return vec3f(p.x,-1.,-p.y);}
  case 4:{return vec3f(p.x,-p.y,1.);}
  default:{return vec3f(-p.x,-p.y,-1.);}
 }
}`;
export const cubeHistoryFragment=direction+`
var sourceSampler:sampler;
var source:texture_cube<f32>;
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let d=cubeLookup(fragmentInputs.uvFace);
 fragmentOutputs.color=textureSampleLevel(source,sourceSampler,d,0.);
}`;
const temporalCompositeFragment=direction+`
uniform hasClouds:f32;uniform historyWeight:f32;
var historySampler:sampler;var history:texture_cube<f32>;
var baseSampler:sampler;var base:texture_2d<f32>;
var cloudsSampler:sampler;var clouds:texture_2d<f32>;
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let uv=fragmentInputs.uvFace;
 let b=textureSampleLevel(base,baseSampler,uv,0.).rgb;
 let c=textureSampleLevel(clouds,cloudsSampler,uv,0.)*uniforms.hasClouds;
 var current=b*(1.-clamp(c.a,0.,1.))+c.rgb;
 if(uniforms.historyWeight>0.){
  let before=textureSampleLevel(history,historySampler,cubeLookup(uv),0.).rgb;
  let luma=vec3f(.2126,.7152,.0722);
  let change=abs(log2(max(dot(current,luma),.0001)/max(dot(before,luma),.0001)));
  current=mix(current,before,uniforms.historyWeight*(1.-smoothstep(.8,2.,change)));
 }
 fragmentOutputs.color=vec4f(current,1.);
}`;

// Keep the last completed capture visible while the next six views are
// acquired. A failed cloud pass invalidates any partial history.
export function captureSequence(passes,cloudSize){
 let captured=false;
 return function render(views,renderClouds,{historyWeight=0,resetHistory=false}={}){
  const preserve=captured&&!resetHistory;
  const weight=preserve&&Number.isFinite(historyWeight)?Clamp(historyWeight,0,.8):0;
  const saved=passes.begin();
  captured=false;
  try{
   if(preserve)for(let i=0;i<6;i++)passes.copy(i);
   for(let i=0;i<6;i++){
    const depth=passes.world(views[i]);
    passes.composite(i,renderClouds(views[i],cloudSize,depth),weight);
   }
   captured=true;
   return preserve?passes.previous:passes.output;
  }finally{passes.end(saved);}
 };
}

// Invoke between scene passes once ready has resolved. The caller supplies
// six world cameras in +X,-X,+Y,-Y,+Z,-Z order and owns their poses.
export function createAircraftCloudProbe(scene,size=128,cloudSize=size){
 const engine=scene.getEngine();
 const target=(name,cube)=>new RenderTargetTexture(name,size,scene,{
  isCube:cube,generateMipMaps:cube,generateDepthBuffer:!cube,
  type:Constants.TEXTURETYPE_HALF_FLOAT,doNotChangeAspectRatio:true
 });
 const base=target('Probe radiance',false),previous=target('Probe history',true),output=target('Probe',true);
 base.createDepthStencilTexture();
 const quad=CreatePlane('Probe composite',{size:2},scene);
 quad.layerMask=0x10000000;quad.alwaysSelectAsActiveMesh=true;quad.isPickable=false;
 const shader=(name,fragmentSource,samplers)=>new ShaderMaterial(name,scene,{vertexSource,fragmentSource},{
  attributes:['position'],uniforms:['face','historyWeight','hasClouds'],samplers,shaderLanguage:ShaderLanguage.WGSL
 });
 const copy=shader('Copy probe',cubeHistoryFragment,['source']).setTexture('source',output);
 const composite=shader('Composite probe',temporalCompositeFragment,['base','clouds','history'])
  .setTexture('base',base).setTexture('clouds',base).setTexture('history',previous);
 for(const m of [copy,composite]){
  m.backFaceCulling=false;m.disableDepthWrite=true;
  m.setFloat('face',0);
 }
 const ready=Promise.all([copy.forceCompilationAsync(quad),composite.forceCompilationAsync(quad)]);
 function draw(dst,material,face){
  quad.material=material;material.setFloat('face',face);
  engine.bindFramebuffer(dst.renderTarget,face);
  try{quad.render(quad.subMeshes[0]);}
  finally{engine.unBindFramebuffer(dst.renderTarget,face!==5);}
 }
 const render=captureSequence({
  previous,output,
  begin(){
   const saved={camera:scene.activeCamera,shadows:scene.shadowsEnabled};
   scene.shadowsEnabled=false;
   base.renderList=scene.meshes.filter(mesh=>mesh!==quad);
   return saved;
  },
  copy(i){draw(previous,copy,i);},
  world(view){
   base.activeCamera=view;base.render();
   return base.depthStencilTexture;
  },
  composite(i,clouds,weight){
   composite.setTexture('clouds',clouds??base).setFloat('hasClouds',Number(!!clouds)).setFloat('historyWeight',weight);
   draw(output,composite,i);
  },
  end(saved){
   scene.activeCamera=saved.camera;scene.shadowsEnabled=saved.shadows;
   engine.restoreDefaultFramebuffer();
  }
 },cloudSize);
 return {ready,render,output,dispose(){
  for(const resource of [quad,copy,composite,base,previous,output])resource.dispose();
 }};
}
