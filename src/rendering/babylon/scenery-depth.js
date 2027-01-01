import {TextureSampler} from '@babylonjs/core/Materials/Textures/textureSampler.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Four 16px tiles per workgroup. The fine level is padded to tile bounds.
// A sky, near-field, cockpit mask or missing sample poisons the whole cell.
export const reduceDepthWGSL=`
@group(0) @binding(0) var source:texture_depth_2d;
@group(0) @binding(1) var<storage,read_write> cells:array<f32>;
@group(0) @binding(2) var<storage,read> params:array<vec4f>;
@group(0) @binding(3) var point:sampler;
var<workgroup> scratch:array<f32,64>;
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
 let dims=textureDimensions(source);
 let tiles=(dims+15u)/16u;
 let stride=tiles.x*4u;
 let pixel=id.xy*4u;
 var d=1.;
 if(all(pixel+3u<dims)){
  // Gather at the intersection of four texels, half a texel away
  // from any footprint change. Cover all 16 depths without filtering.
  let step=1./vec2f(dims);
  let uv=vec2f(pixel+1u)*step;
  let a=textureGather(source,point,uv);
  let b=textureGather(source,point,uv,vec2i(2,0));
  let c=textureGather(source,point,uv,vec2i(0,2));
  let e=textureGather(source,point,uv,vec2i(2,2));
  let lo=min(min(a,b),min(c,e));
  let hi=max(max(a,b),max(c,e));
  d=select(0.,min(min(lo.x,lo.y),min(lo.z,lo.w)),all(hi<vec4f(params[10].w)));
  cells[id.y*stride+id.x]=d;
 }else{
  d=0.;
  if(all(id.xy<tiles*4u)){cells[id.y*stride+id.x]=0.;}
 }
 scratch[lane]=d;
 workgroupBarrier();
 if(all(id.xy%4u==vec2u(0)) && all(pixel<dims)){
  for(var y=0u;y<4u;y++){
   for(var x=0u;x<4u;x++){d=min(d,scratch[lane+y*8u+x]);}
  }
  cells[stride*tiles.y*4u+(id.y/4u)*tiles.x+id.x/4u]=d;
 }
}`;

// Bound each clip component using the support function of the actual
// envelope. Fitted tree radii enclose a disk, and billboard extents
// enclose a sphere. Independent scenery axes still describe a box.
export const occlusionSource=(binding,envelope='box')=>`
@group(0) @binding(${binding}) var<storage,read> cells:array<f32>;
fn occluded(p:vec4f,x:vec3f,y:vec3f,z:vec3f)->bool{
 let m=config.previous;
 let q=m*p;
 ${envelope==='sphere'?`let r=x.x*sqrt(m[0]*m[0]+m[1]*m[1]+m[2]*m[2])*1.00001;`:
   envelope==='cylinder'?`let r=(x.x*sqrt(m[0]*m[0]+m[2]*m[2])+y.y*abs(m[1]))*1.00001;`:
   'let r=abs(m*vec4f(x,0.))+abs(m*vec4f(y,0.))+abs(m*vec4f(z,0.));'}
 let near=q.w-r.w;
 if(!(near>300.)){return false;}
 let far=q.w+r.w;
 // Babylon flips clip Y for offscreen targets, cancelling WebGPU viewport inversion.
 let centre=q.xy;
 let a=centre-r.xy;
 let b=centre+r.xy;
 let dims=config.viewport.xy;
 let edge=config.viewport.z;
 let left=(min(a/near,a/far)+1.)*.5*dims-edge;
 let right=(max(b/near,b/far)+1.)*.5*dims+edge;
 if(!all(left>=vec2f(0.)) || !all(right<dims)){return false;}
 let coarse=any(right-left>vec2f(28.));
 let scale=select(4u,16u,coarse);
 let tiles=(vec2u(dims)+15u)/16u;
 let stride=select(tiles.x*4u,tiles.x,coarse);
 let base=select(0u,tiles.x*tiles.y*16u,coarse);
 let start=vec2u(left)/scale;
 let end=vec2u(right)/scale;
 if(any(end-start>vec2u(7))){return false;}
 // Test the nearest possible point with a depth margin for self-occlusion.
 let limit=(q.z+r.z)/near*1.08+0.0000001;
 for(var j=start.y;j<=end.y;j++){
  for(var i=start.x;i<=end.x;i++){
   if(!(cells[base+j*stride+i]>limit)){return false;}
  }
 }
 return true;
}`;

export const occlusionWGSL=occlusionSource(3);

export function depthHistory(){
 const previous=Matrix.Identity(),position=new Vector3(),view=Matrix.Identity(),lens=Matrix.Identity();
 let last,pass,resource,revision;
 return function prepare(target,clip,frame,terrain,data){
  const camera=target.activeCamera,depth=target.depthStencilTexture;
  const p=camera?.projection?.m,texture=depth?._hardwareTexture?.view;
  if(!texture||target.renderTarget?._disableEngineYFlip||target.samples!==1||!camera.position||!camera.view.m||
     p?.[11]!==-1||!(p[14]>0)||!(p[10]>=0)||!(p[14]/150-p[10]<1)){
   last=undefined;return false;
  }
  const {width,height}=depth;
  const delta=Vector3.Distance(position,camera.position);
  let valid=last===frame-1&&pass===target.renderPassId&&resource===texture&&revision===terrain&&delta<=3;
  for(let i=0;i<12&&valid;i++){
   valid=Math.abs(camera.view.m[i]-view.m[i])<.025&&Math.abs(p[i]-lens.m[i])<.005;
  }
  if(valid){
   previous.copyToArray(data,24);
   const l=lens.m;
   data[40]=width;data[41]=height;
   // Bound screen motion at the nearest accepted occluder, including
   // forward translation and the previous off-axis projection.
   data[42]=3+Math.ceil(delta*Math.max(width*(Math.abs(l[0])+1+Math.abs(l[8])),
    height*(Math.abs(l[5])+1+Math.abs(l[9])))/(2*(150-delta)));
   data[43]=l[14]/150-l[10];
  }
  last=frame;pass=target.renderPassId;resource=texture;revision=terrain;
  previous.copyFrom(clip);position.copyFrom(camera.position);view.copyFrom(camera.view);lens.copyFrom(camera.projection);
  return valid;
 };
}

export function createDepthHierarchy(engine,config,visibility){
 const reduce=new ComputeShader('Scenery depth minima',engine,{computeSource:reduceDepthWGSL},
  {bindingsMapping:{source:{group:0,binding:0},cells:{group:0,binding:1},params:{group:0,binding:2},point:{group:0,binding:3}}});
 reduce.setTextureSampler('point',new TextureSampler().setParameters(0,0,0,1,Constants.TEXTURE_NEAREST_SAMPLINGMODE));
 engine.flightGpu?.compute(reduce);
 reduce.setStorageBuffer('params',config);
 let cells,bytes=0;
 const prepare=depthHistory();
 return {
  update(target,clip,frame,terrain,data){
   if(!prepare(target,clip,frame,terrain,data))return false;
   const depth=target.depthStencilTexture,{width,height}=depth;
   const size=Math.ceil(width/16)*Math.ceil(height/16)*17*4;
   if(size>bytes){
    cells?.dispose();
    cells=new StorageBuffer(engine,size);bytes=size;
    reduce.setStorageBuffer('cells',cells);
    visibility.setStorageBuffer('cells',cells);
   }
   reduce.setInternalTexture('source',depth);
   return visibility.isReady()&&reduce.isReady();
  },
  dispatch(data){
   // Borrowed until the next submit. The forest consumes the very same
   // reduction on this encoder, never a stale texture from a skipped frame.
   if(reduce.dispatch(Math.ceil(data[40]/32),Math.ceil(data[41]/32))){
    return {cells,projection:data.subarray(24,44)};
   }
  },
  dispose(){cells?.dispose();}
 };
}
