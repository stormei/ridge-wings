import '@babylonjs/core/Engines/WebGPU/Extensions/engine.renderTargetTexture.js';
import {Matrix,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {fsr1UpscalePixelShaderWGSL} from '@babylonjs/core/ShadersWGSL/fsr1Upscale.fragment.js';
import {fsr1SharpenPixelShaderWGSL} from '@babylonjs/core/ShadersWGSL/fsr1Sharpen.fragment.js';
import {Matrix4,Vector3} from 'three';

// Independent of the aircraft's sampling phase. Coordinates are fractions
// of one landscape pixel. The mean of a complete cycle is the pixel centre.
export const sceneryOffsets=[[-.375,.125],[.125,.375],[.375,-.125],[-.125,-.375]];

// Static-world velocity from the depth attachment, with the inverse and
// previous projection combined in double precision before the GPU upload.
// Reverse depth zero is the sky. Clouds already have a separate history.
// The cockpit coverage mask writes one and must never enter world history.
const hdr=`
fn landscapeLinear(v:vec3f)->vec3f {
 let encoded=clamp(v,vec3f(0.),vec3f(.9995));
 let linear=encoded*encoded;
 return linear/(1.-linear);
}
`;
export const sceneryResolveWGSL=hdr+`
var landscape: texture_2d<f32>;
var landscapeDepth: texture_depth_2d;
var lastLandscape: texture_2d<f32>;
var lastLandscapeSampler: sampler;
uniform reprojection: mat4x4f;
uniform rangeParams: vec4f;
fn sampleWorld(p:vec2i)->vec3f {
 return max(textureLoad(landscape,p,0).rgb,vec3f(0.));
}
fn accumulateWorld(p:vec2i,z:f32,metres:f32,rgb:vec3f)->vec3f {
 if(uniforms.rangeParams.z<.5 || metres<=0.){return rgb;}
 let dims=vec2i(textureDimensions(landscape));
 let uv=(vec2f(p)+.5)/vec2f(dims);
 let clip=uniforms.reprojection*vec4f(uv*2.-1.,z,1.);
 if(clip.w<=0.){return rgb;}
 let prev=clip.xy/clip.w*.5+.5;
 if(any(abs(prev-.5)>=vec2f(.5))){return rgb;}
 let h=textureSampleLevel(lastLandscape,lastLandscapeSampler,prev,0.);
 let expected=metres*clip.w;
 // Disocclusion at a ridge, a treetop or a cockpit edge.
 if(h.a<=0. || abs(h.a-expected)>.35+.035*expected){return rgb;}
 let a=sampleWorld(min(p+vec2i(1,0),dims-1));
 let b=sampleWorld(max(p-vec2i(1,0),vec2i(0)));
 let c=sampleWorld(min(p+vec2i(0,1),dims-1));
 let d=sampleWorld(max(p-vec2i(0,1),vec2i(0)));
 let lo=min(rgb,min(min(a,b),min(c,d)));
 let hi=max(rgb,max(max(a,b),max(c,d)));
 let old=clamp(select(h.rgb,landscapeLinear(h.rgb),uniforms.rangeParams.w>.5),lo,hi);
 let speed=length((prev-uv)*vec2f(dims));
 let change=length(rgb-old)/(.035+length(hi)+length(hi-lo));
 let keep=mix(.82,.28,smoothstep(2.,30.,speed))*(1.-smoothstep(.25,.65,change));
 return mix(rgb,old,keep);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let p=vec2i(fragmentInputs.position.xy);
 let z=textureLoad(landscapeDepth,p,0);
 let u=uniforms.rangeParams;
 if(z>=1.){
  fragmentOutputs.color=vec4f(0.,0.,0.,-1.);
 }else{
  let metres=select(0.,min(65000.,u.y/max(z+u.x,1e-10)),z>0.);
  let colour=accumulateWorld(p,z,metres,sampleWorld(p));
  fragmentOutputs.color=vec4f(select(colour,sqrt(colour/(1.+colour)),u.w>.5),metres);
 }
}`;

// FSR expects bounded perceptual colour. Normally encode once per landscape
// pixel at the end of TAA, instead of once per EASU tap. Covered pixels
// inside the cockpit have a negative history depth and need no upscale.
export const easu=fsr1UpscalePixelShaderWGSL.shader.split('@fragment')[0]+`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let ip=vec2u(fragmentInputs.position.xy);
 let src=vec2i(fragmentInputs.position.xy*uniforms.con0.xy);
 if(textureLoad(textureSampler,src,0).a<0.){
  fragmentOutputs.color=vec4f(0.);
 }else{
  var pix:vec3f;
  FsrEasuF(&pix,ip,uniforms.con0,uniforms.con1,uniforms.con2,uniforms.con3);
  fragmentOutputs.color=vec4f(pix,1.);
 }
}`;
// Standalone diagnostic mode without TAA has no intermediate target.
const directEasu=fsr1UpscalePixelShaderWGSL.shader.replace(/return textureGather\(([^;]+)\);/g,
 'let c=max(vec4f(0.),textureGather($1));return sqrt(c/(1.+c));');

// Run the original sharpening kernel only at exposed scenery pixels. This
// avoids a second native-size target and a full-screen pass behind the panel.
export const scenerySampleWGSL=hdr+fsr1SharpenPixelShaderWGSL.shader.split('@fragment')[0]+`
var textureSamplerSampler:sampler;
fn sceneryPixel(p:vec2i,uv:vec2f)->vec3f {
 if(uniforms.con.x<=0.){
  return textureSampleLevel(textureSampler,textureSamplerSampler,uv,0.).rgb;
 }
 var r:f32;var g:f32;var b:f32;
 FsrRcasF(&r,&g,&b,vec2u(p),uniforms.con);
 return landscapeLinear(vec3f(r,g,b));
}
`;

export function landscapeHistoryValid(last,camera,width,height){
 return last.width===width&&last.height===height&&last.near===camera.near&&
  Math.abs(last.fov-camera.fov)<2&&last.eye.distanceToSquared(camera.position)<10000&&
  Math.abs(last.rotation.dot(camera.quaternion))>.985;
}

export function createSceneryResolve(scene,scenery,screen,target){
 const engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 const params=new URLSearchParams(globalThis.location?.search);
 const temporal=engine.isWebGPU&&params.get('scenerytaa')!=='0';
 const upscale=engine.isWebGPU&&params.get('fsr')!=='0';
 if(!temporal&&!upscale)return null;
 const history=[],passes=[],meshes=[],constants=Array.from({length:4},()=>new Vector4());
 const range=new Vector4(),reprojection=Matrix.Identity();
 const previous=new Matrix4(),current=new Matrix4(),transform=new Matrix4();
 const last={eye:new Vector3(),rotation:null};
 function layer(name,source){
  const mesh=screen(name,source);
  meshes.push(mesh);
  return mesh;
 }
 function buffer(name,mesh){
  const t=target(name,false);
  t.renderList=[mesh];
  return t;
 }
 function resize(t,width,height){
  if(t.getRenderWidth()!==width||t.getRenderHeight()!==height)t.resize({width,height});
 }
 const resolve=temporal&&layer('Landscape temporal resolve',sceneryResolveWGSL);
 if(resolve){
  resolve.material.options.samplers.push('landscapeDepth');
  resolve.material.setTexture('landscape',scenery);
  resolve.material.onBindObservable.add(mesh=>{
   mesh.subMeshes[0].effect.setDepthStencilTexture('landscapeDepth',scenery);
  });
  for(let i=0;i<2;i++)history.push(buffer('Landscape history '+i,resolve));
 }
 let zoom,scaled,index=0,phase=0;
 const sharpen=new Vector4();
 function begin(source,camera,width,height,w,h,present){
  passes.length=0;
  let input=scenery;
  const fsr=upscale&&width<w&&height<h;
  if(temporal){
   for(const t of history)resize(t,width,height);
   const valid=landscapeHistoryValid(last,source,width,height);
   if(!valid)phase=0;
   const e=camera.elements;
   // Keep the history on the centred grid. Only jitter the world raster,
   // never mutate the physics, weather or aircraft camera projection.
   current.fromArray(e).multiply(source.matrixWorldInverse);
   transform.copy(current).invert().premultiply(previous);
   Matrix.FromArrayToRef(transform.elements,0,reprojection);
   previous.copy(current);
   resolve.material.setMatrix('reprojection',reprojection)
    .setVector4('rangeParams',range.set(e[10],e[14],valid?1:0,0))
    .setTexture('lastLandscape',history[1-index]);
   if(resolve.material.isReady(resolve)){
    const [x,y]=sceneryOffsets[phase++%4];
    e[8]+=2*x/width;e[9]+=2*y/height;
    Matrix.FromArrayToRef(e,0,camera.projection);
    last.width=width;last.height=height;last.near=source.near;last.fov=source.fov;
    last.eye.copy(source.position);
    (last.rotation??=source.quaternion.clone()).copy(source.quaternion);
    input=history[index];index=1-index;
    passes.push(input);
   }else last.width=0;
   canvas.dataset.sceneryTaa=input===scenery?'pending':valid?'reproject':'reset';
  }else canvas.dataset.sceneryTaa='off';
  if(fsr&&(!temporal||input!==scenery)){
   zoom??=layer('Landscape FSR 1 EASU',temporal?easu:directEasu);
   scaled??=buffer('Landscape upscale',zoom);
   resize(scaled,w,h);
   const x=width/w,y=height/h;
   zoom.material.setTexture('textureSampler',input)
    .setVector4('con0',constants[0].set(x,y,.5*x-.5,.5*y-.5))
    .setVector4('con1',constants[1].set(1/width,1/height,1/width,-1/height))
    .setVector4('con2',constants[2].set(-1/width,2/height,1/width,2/height))
    .setVector4('con3',constants[3].set(0,4/height,0,0));
   if(zoom.material.isReady(zoom)){
    input=scaled;passes.push(input);
   }
  }
  const sharpened=fsr&&input===scaled;
  if(temporal){
   if(last.encoded!==sharpened)range.z=0;
   last.encoded=sharpened;
   range.w=sharpened?1:0;
  }
  present.setTexture('textureSampler',input).setVector4('con',sharpen.set(sharpened?.55:0,0,0,0));
  canvas.dataset.sceneryFsr=sharpened?'easu+rcas':'off';
  return sharpened;
 }
 return {passes,begin,reset(){last.width=0;passes.length=0;},dispose(){
  for(const mesh of meshes){mesh.material.dispose();mesh.dispose();}
  for(const t of history)t.dispose();
  scaled?.dispose();
 }};
}
