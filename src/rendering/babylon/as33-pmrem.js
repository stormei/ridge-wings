// WGSL port of Three.js PMREMGenerator and cube_uv_reflection_fragment
// (MIT, three.js authors). The visible-normal filter has V = N, so its
// tangent-space Hammersley directions are identical for every output texel.
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';

// Reserve 512 px for the mirror band. Keep the broad GGX lobes at
// their original resolution and cost, packed below the sharp faces.
export const probeSize=512;
const filteredSize=256;
export const atlasHeight=2*(probeSize+filteredSize);
const levels=10, samples=256;

export function levelRect(i){
 if(i===0)return {size:probeSize,x:0,y:0};
 const size=Math.max(16,filteredSize>>i);
 return {size,x:Math.max(0,i-4)*48,y:atlasHeight-4*size};
}

// Reflect the normal about the sampled half vector. Store N.L in z and
// the normalized integration weight in w. Negative-z samples have no flux.
export function ggxDirections(){
 const data=new Float32Array(4*samples*levels);
 for(let i=1;i<=levels;i++){
  const r=i/levels;
  const increment=Math.sqrt(2*i-1)/levels*1.25*r;
  const alpha=increment*increment;
  let sum=0;
  const base=(i-1)*samples*4;
  for(let j=0;j<samples;j++){
   const u=j/samples;
   let v=0;
   for(let bits=j,unit=.5;bits;bits>>=1,unit*=.5)v+=(bits&1)*unit;
   const inv=1/(alpha*alpha*u+1-u);
   const xy=2*alpha*Math.sqrt(u*(1-u))*inv;
   const z=2*(1-u)*inv-1;
   const p=base+j*4;
   data[p]=xy*Math.cos(2*Math.PI*v);
   data[p+1]=xy*Math.sin(2*Math.PI*v);
   data[p+2]=z;
   data[p+3]=Math.max(z,0);
   sum+=data[p+3];
  }
  for(let j=0;j<samples;j++)data[base+4*j+3]/=sum;
 }
 return data;
}

// Face coordinates have a one-texel border rendered from the adjacent
// directions. Filtering at a cube seam therefore never reads another tile.
const cubeCoords=`
fn cubeFace(d:vec3f)->vec4f{
 let a=abs(d);
 var point:vec2f;
 var face:vec2f;
 if(a.x>max(a.y,a.z)){
  point=vec2f(sign(d.x)*d.z,d.y)/a.x;
  face=vec2f(0.,select(1.,0.,d.x>0.));
 }else if(a.z>a.y){
  point=vec2f(-sign(d.z)*d.x,d.y)/a.z;
  face=vec2f(2.,select(1.,0.,d.z>0.));
 }else{
  point=vec2f(-d.x,-sign(d.y)*d.z)/a.y;
  face=vec2f(1.,select(1.,0.,d.y>0.));
 }
 return vec4f(face,.5*point+.5);
}
fn cubePixel(faceUV:vec4f,size:f32)->vec2f{
 return size*faceUV.xy+1.+faceUV.zw*(size-2.);
}`;

export const environmentWGSL=cubeCoords+`
var meOutdoorSampler:sampler;
var meOutdoor:texture_2d<f32>;
fn pmremLevel(d:vec4f,level:f32)->vec3f{
 let size=select(max(16.,exp2(8.-level)),${probeSize}.,level==0.);
 let corner=vec2f(48.*max(0.,level-4.),select(${atlasHeight}.-4.*size,0.,level==0.));
 return textureSampleLevel(meOutdoor,meOutdoorSampler,(corner+cubePixel(d,size))/vec2f(${3*probeSize}.,${atlasHeight}.),0.).rgb;
}
fn outdoorLight(d:vec3f,r:f32)->vec3f{
 // Both mip levels use the same face, orientation and normalized point.
 let faceUV=cubeFace(d);
 if(r>=1.){return pmremLevel(faceUV,10.);}
 var lod=8.+2.*log2(max(.001,1.16*r));
 // Level zero now spans two octaves down to the first 128 px band.
 // Keep polished surfaces on the sharp band longer, tapering to the
 // original response by level two.
 if(lod>0.&&lod<2.){lod*=.5+.25*lod;}
 if(r>=.21){lod=4.+(r-.21)/.095;}
 if(r>=.4){lod=6.+(r-.4)*7.5;}
 if(r>=.8){lod=9.+(r-.8)*5.;}
 lod=clamp(lod,0.,10.);
 let low=floor(lod);
 let first=pmremLevel(faceUV,low);
 if(lod==low){return first;}
 return mix(first,pmremLevel(faceUV,low+1.),fract(lod));
}`;

const vertexSource=`
attribute position:vec3f;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 vertexOutputs.position=vec4f(vertexInputs.position.xy,0.,1.);
}`;
// Keep the viewport and fragment position in full-target coordinates.
// Selector 0 is the original full quad, -1 and +1 meet exactly at x=192
// between texel centres. The 256-tap kernel and its seam guard never change.
const bandVertex=`
attribute position:vec3f;
uniform probeBand:f32;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 let p=vertexInputs.position.xy;
 let x=select(.5*(p.x+uniforms.probeBand),p.x,uniforms.probeBand==0.);
 vertexOutputs.position=vec4f(x,p.y,0.,1.);
}`;
const directionWGSL=`
uniform faceSize:f32;
fn cubeDirection(pixel:vec2f)->vec3f{
 let face=floor(pixel/uniforms.faceSize);
 let p=2.*(pixel-face*uniforms.faceSize-1.)/(uniforms.faceSize-2.)-1.;
 let s=1.-2.*face.y;
 if(face.x<.5){return vec3f(s,p.y,s*p.x);}
 if(face.x<1.5){return vec3f(-p.x,s,-s*p.y);}
 return vec3f(-s*p.x,p.y,s);
}`;
const project=directionWGSL+`
var probeSampler:sampler;
var probe:texture_cube<f32>;
var previousAtlas:texture_2d<f32>;
uniform historyWeight:f32;
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let d=cubeDirection(fragmentInputs.position.xy)*vec3f(1.,-1.,-1.);
 var color=textureSampleLevel(probe,probeSampler,d,0.).rgb;
 // The atlas still contains the last complete outdoor capture. Its full
 // resolution level has the same orientation and borders as this pass.
 if(uniforms.historyWeight>0.){
  let before=textureLoad(previousAtlas,vec2i(fragmentInputs.position.xy),0).rgb;
  let y=vec3f(.2126,.7152,.0722);
  let change=abs(log2(max(dot(color,y),.0001)/max(dot(before,y),.0001)));
  color=mix(color,before,uniforms.historyWeight*(1.-smoothstep(.8,2.,change)));
 }
 fragmentOutputs.color=vec4f(color,1.);
}`;
const convolve=directionWGSL+cubeCoords+`
var sourceLevelSampler:sampler;
var sourceLevel:texture_2d<f32>;
var directions:texture_2d<f32>;
uniform kernelRow:f32;
uniform seamGuard:f32;
// Project a vector onto one known face, with its positive major axis
// last. This is linear, so the selection can be done once per basis.
fn faceSpace(d:vec3f,face:vec2f)->vec3f{
 let s=1.-2.*face.y;
 if(face.x<.5){return vec3f(s*d.z,d.y,s*d.x);}
 if(face.x<1.5){return vec3f(-d.x,-s*d.z,s*d.y);}
 return vec3f(-s*d.x,d.y,s*d.z);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let n=normalize(cubeDirection(fragmentInputs.position.xy));
 let up=select(vec3f(1.,0.,0.),vec3f(0.,0.,1.),abs(n.z)<.999);
 let t=normalize(cross(up,n));
 let tangentToWorld=mat3x3f(t,cross(n,t),n);
 let dims=vec2f(textureDimensions(sourceLevel));
 var result=vec3f(0.);
 // Narrow lobes away from the seams stay on the output face. The
 // guard is calculated from the largest tangent slope in the kernel.
 // Keep all 256 taps and their order, including the general seam path.
 let pixel=fragmentInputs.position.xy;
 let face=floor(pixel/uniforms.faceSize);
 let local=pixel-face*uniforms.faceSize;
 if(all(min(local,uniforms.faceSize-local)>vec2f(uniforms.seamGuard))){
  let basis=mat3x3f(faceSpace(t,face),faceSpace(tangentToWorld[1],face),faceSpace(n,face));
  let center=(face+.5)*(.5*dims.y)/dims;
  let scale=(.25*dims.y-1.)/dims;
  for(var i=0;i<${samples};i++){
   let tap=textureLoad(directions,vec2i(i,i32(uniforms.kernelRow)),0);
   let p=basis*tap.xyz;
   result+=textureSampleLevel(sourceLevel,sourceLevelSampler,center+scale*(p.xy/p.z),0.).rgb*tap.w;
  }
  fragmentOutputs.color=vec4f(result,1.);
  return fragmentOutputs;
 }
 for(var i=0;i<${samples};i++){
  let tap=textureLoad(directions,vec2i(i,i32(uniforms.kernelRow)),0);
  if(tap.w<=0.){break;}
  let uv=cubePixel(cubeFace(tangentToWorld*tap.xyz),dims.y*.5)/dims;
  result+=textureSampleLevel(sourceLevel,sourceLevelSampler,uv,0.).rgb*tap.w;
 }
 fragmentOutputs.color=vec4f(result,1.);
}`;

// WebGPU forbids reading a subresource while rendering into it. The small
// staging levels also keep the per-flight-draw binding cost to one sampler.
const indices=Array.from({length:levels+1},(_,i)=>i);
const pack=indices.map(i=>'var band'+i+':texture_2d<f32>;').join('\n')+`
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let p=vec2i(fragmentInputs.position.xy);
 var c=vec4f(0.);
 ${indices.map(i=>{
  const {x,y,size}=levelRect(i);
  return `if(p.y>=${y} && p.y<${y+size*2} && p.x>=${x} && p.x<${x+size*3}){
    c=textureLoad(band${i},p-vec2i(${x},${y}),0);
   }`;
 }).join(' else ')}
 fragmentOutputs.color=c;
}`;

// The centre of the first usable pixel is 1.5 texels from the tile
// edge. For an unnormalized ray (u,v,1), its distance to the nearest
// dividing plane is (1-max(abs(u),abs(v)))/sqrt(2). Normalizing divides
// that distance by at most sqrt(3). Keep a full border texel as well.
export function seamGuard(directions,level){
 const {size}=levelRect(level);
 let slope=0;
 for(let j=0;j<samples;j++){
  const k=((level-1)*samples+j)*4;
  const z=directions[k+2];
  if(z<=0)return size;
  slope=Math.max(slope,Math.hypot(directions[k],directions[k+1])/z);
 }
 return 1+.5*(size-2)*Math.sqrt(6)*slope;
}

function createProbeBands(scene,target,plane){
 const data=scene.getEngine().getRenderingCanvas()?.dataset;
 const stats={left:0,right:0,retries:0,full:0};
 if(data)data.meProbeBands=JSON.stringify(stats);
 let next=-1,issued=false;
 // A skipped draw must not advance the chain or expose a partial level.
 // This is a submission marker, never a readback or GPU completion fence.
 plane.onAfterRenderObservable.add(()=>{issued=true;});
 function restore(){
  target.skipInitialClear=false;
  plane.material.setFloat('probeBand',0);
 }
 restore();
 return {
  begin(){
   issued=false;
   target.skipInitialClear=next===1;
   plane.material.setFloat('probeBand',next);
  },
  finish(){
   restore();
   const done=issued&&next!==-1;
   if(!issued){stats.retries++;next=0;}
   else if(next===-1){stats.left++;next=1;}
   else{
    if(next===1)stats.right++;
    else stats.full++;
    next=-1;
   }
   if(data)data.meProbeBands=JSON.stringify(stats);
   return done;
  },
  dispose(){if(data)delete data.meProbeBands;}
 };
}

export function createMeEnvironment(scene,probe,bands=false){
 const directions=ggxDirections();
 const taps=new RawTexture(directions,samples,levels,Constants.TEXTUREFORMAT_RGBA,
  scene,false,false,Constants.TEXTURE_NEAREST_SAMPLINGMODE,Constants.TEXTURETYPE_FLOAT);
 const targets=[],planes=[];
 function pass(name,fragmentSource,width,height,vertex=vertexSource){
  const mesh=CreatePlane(name,{size:2},scene);
  mesh.isPickable=false;
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.layerMask=0x10000000;
  const material=mesh.material=new ShaderMaterial(name,scene,{vertexSource:vertex,fragmentSource},{
   attributes:['position'],uniforms:[],shaderLanguage:ShaderLanguage.WGSL
  });
  material.backFaceCulling=false;
  material.disableDepthWrite=true;
  const target=new RenderTargetTexture(name,{width,height},scene,{
   type:Constants.TEXTURETYPE_HALF_FLOAT,generateDepthBuffer:false,generateMipMaps:false,
   samplingMode:Constants.TEXTURE_BILINEAR_SAMPLINGMODE,doNotChangeAspectRatio:true
  });
  target.renderList=[mesh];
  target.renderParticles=false;
  targets.push(target);
  planes.push(mesh);
  return material;
 }
 for(const i of indices){
  const {size}=levelRect(i);
  const shader=pass('Me GGX '+i,i?convolve:project,3*size,2*size,bands&&i===1?bandVertex:vertexSource);
  shader.setFloat('faceSize',size);
  if(i)shader.setTexture('sourceLevel',targets[i-1]).setTexture('directions',taps).setFloat('kernelRow',i-1)
   .setFloat('seamGuard',seamGuard(directions,i));
  else shader.setTexture('probe',probe);
 }
 const atlas=pass('Me prefiltered sky',pack,3*probeSize,atlasHeight);
 for(const i of indices)atlas.setTexture('band'+i,targets[i]);
 const projectMaterial=planes[0].material;
 projectMaterial.setTexture('previousAtlas',targets.at(-1)).setFloat('historyWeight',0);
 let initialized=false;
 const split=bands?createProbeBands(scene,targets[1],planes[1]):null;
 // Start all pipelines together. A cold WebGPU pipeline can miss
 // its first draw, so keep requesting captures until the chain is ready.
 function prepare(source=probe){
  projectMaterial.setTexture('probe',source);
  projectMaterial.setFloat('historyWeight',initialized?.55:0);
  let complete=true;
  for(const mesh of planes)if(!mesh.material.isReady(mesh))complete=false;
  initialized=complete;
  return complete;
 }
 return {texture:targets.at(-1),targets,prepare,split,dispose(){
  split?.dispose();
  for(const t of targets)t.dispose();
  for(const plane of planes){plane.material.dispose();plane.dispose();}
  taps.dispose();
 }};
}
