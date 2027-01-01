import {forestOutputFlags} from './forest-output.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {MIDDLE,SHIFT} from '../../scenery/vegetation/forest-detail.js';
import {occlusionSource} from './scenery-depth.js';

// One 16K billboard page spans eight workgroups. Publish a single stable
// draw per page with no subgroup-size dependency.
const pages=8,capacity=16384,stride=14,bytes=capacity*stride*4;
const header=100;
export const farConfigFloats=header+4*pages;
export const farScanBytes=pages*8*128*8;
const common=`
struct View { view:mat4x4f, projection:mat4x4f, eye:vec4f }
struct Params {
 mainView:View, water:View, lod:vec4f, density:vec4f, previous:mat4x4f, viewport:vec4f,
 page:array<vec4u,${pages}>
}
// Seven vec2s retain the existing 56-byte vertex layout with no padding.
struct Stem { base:vec2f, zh:vec2f, shape:vec2f, kind:vec2f, slope:vec2f, ground:vec2f, time:vec2f }
@group(0) @binding(0) var<storage,read> config:Params;
@group(0) @binding(1) var<storage,read> stems:array<Stem>;
`;

export const farScanWGSL=depth=>common+`
@group(0) @binding(2) var<storage,read_write> scan:array<vec2u>;
var<workgroup> prefix:array<u32,128>;
${depth?occlusionSource(3,'sphere'):''}

fn keep(t:Stem,v:View,primary:bool,quad:bool)->bool{
 let h=t.zh.y*config.lod.x;
 let centre=vec3f(t.base.x,t.base.y+h*.5,t.zh.x);
 // Bound the quad or folded fan in its orthonormal camera frame.
 // D includes maximum ledge spread. The fan stops bending before
 // widening starts at 3 km. See te6-forest-order.test.mjs.
 let eye=v.eye.xyz-centre;
 let d=max(.01,length(eye));
 let diameter=t.shape.x*config.lod.x*1.356*(1.+.55*smoothstep(3000.,7000.,d));
 let flat=quad||d>=2850.;
 let diag2=h*h+diameter*diameter;
 var radius2=.373*(diag2+diameter*diameter);
 if(!flat){
  // From below, the fan centre's depth grows as 1/cos(elevation).
  // Keep near-vertical upward views instead of relying on a small bound.
  if(eye.y<-.90*d){return true;}
  radius2=.85*diag2+.56*diameter*diameter;
 }
 let extent=sqrt(radius2)+2.;
 let clip=v.projection*(v.view*vec4f(centre,1.));
 let axes=abs(vec2f(v.projection[0].x,v.projection[1].y));
 if(any(abs(clip.xy)>vec2f(clip.w+2.)+extent*(axes+abs(v.projection[2].xy)+1.))){return false;}
 // Retain the overlap of the mesh and billboard dissolves, including
 // promoted silhouettes. Only reject stems past the end of the fade.

 let scale=config.lod.y*clamp(sqrt(h*config.lod.z/9800.),.62,1.22);
 let lo=(${MIDDLE.start}.+fract(t.shape.y*${SHIFT})*${MIDDLE.spread}.)*scale*(1.+t.time.y);
 let r=max(0.,d-2.)/config.density.y;
 if(d+2.<lo || d>config.density.z+2. || t.ground.y*(1.+r*r*r)>config.density.x*1.001){return false;}
 ${depth?`if(primary&&occluded(vec4f(centre,1.),vec3f(extent,0.,0.),vec3f(0.,extent,0.),vec3f(0.,0.,extent))){return false;}`:''}
 return true;
}
@compute @workgroup_size(128)
fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3u){
 let page=config.page[group.x];
 let offset=group.y*2048u+lane*16u;
 var mask=0u;
 for(var i=0u;i<16u;i++){
  if(offset+i>=page.x){break;}
  let t=stems[page.z*16384u+offset+i];
  if(keep(t,config.mainView,true,page.w==3u)||(config.lod.w>0.&&keep(t,config.water,false,page.w==3u))){mask|=1u<<i;}
 }
 var total=countOneBits(mask);
 prefix[lane]=total;
 for(var step=1u;step<128u;step*=2u){
  workgroupBarrier();
  if(lane>=step){total+=prefix[lane-step];}
  workgroupBarrier();
  prefix[lane]=total;
 }
 scan[group.x*1024u+offset/16u]=vec2u(mask,total);
}`;

export const farEmitSource=shared=>common+`
struct Draw { indices:u32, instances:u32, first:u32, base:i32, offset:u32 }
@group(0) @binding(2) var<storage,read> scan:array<vec2u>;
@group(0) @binding(3) var<storage,read_write> visible:array<Stem>;
@group(0) @binding(4) var<storage,read_write> draws:array<Draw>;
@compute @workgroup_size(128)
fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3u){
 let page=config.page[group.x];
 let offset=group.y*2048u+lane*16u;
 let row=scan[group.x*1024u+offset/16u];
 var total=row.y;
 for(var j=0u;j<group.y;j++){total+=scan[group.x*1024u+j*128u+127u].y;}
 var dst=group.x*16384u+total-countOneBits(row.x);
 var mask=row.x;
 while(mask!=0u){
  visible[dst]=stems[page.z*16384u+offset+firstTrailingBit(mask)];
  mask=mask&(mask-1u);
  dst++;
 }
 if(group.y==7u&&lane==127u){draws[group.x]=Draw(page.y,total,0u,0,${shared?'group.x*16384u':'0u'});}
}`;

export const farEmitWGSL=farEmitSource(false);
const keys=['growth','lodScale','projection','density','halfDensity','rangeEnd'];
export function createFarForest(engine,canvas,putCamera,syncSlot,shared=false){
 const pending=[],slots=Array.from({length:pages},()=>({})),bindings=new WeakMap();
 const data=new Float32Array(farConfigFloats),words=new Uint32Array(data.buffer);
 let frame=0,sourceBytes=0,depthFrames=0,gpu;
 function allocate(){
  const config=new StorageBuffer(engine,data.byteLength);
  const stems=new StorageBuffer(engine,pages*bytes),visible=new StorageBuffer(engine,pages*bytes,forestOutputFlags(shared));
  const scan=new StorageBuffer(engine,farScanBytes);
  const draws=new StorageBuffer(engine,pages*20,Constants.BUFFER_CREATIONFLAG_INDIRECT|3);
  function shader(name,computeSource,outputs){
   const mapping={config:{group:0,binding:0},stems:{group:0,binding:1},scan:{group:0,binding:2},...outputs};
   const stage=new ComputeShader(name,engine,{computeSource},{bindingsMapping:mapping});
   engine.flightGpu?.compute(stage);
   stage.setStorageBuffer('config',config);stage.setStorageBuffer('stems',stems);stage.setStorageBuffer('scan',scan);
   return stage;
  }
  const plain=shader('Forest billboard scan',farScanWGSL(false),{});
  const depth=shader('Forest billboard depth',farScanWGSL(true),{cells:{group:0,binding:3}});
  const emit=shader('Forest billboard compaction',farEmitSource(shared),{visible:{group:0,binding:3},draws:{group:0,binding:4}});
  emit.setStorageBuffer('visible',visible);emit.setStorageBuffer('draws',draws);
  return {config,stems,visible,draws,plain,depth,emit,dispose(){
   for(const b of [config,stems,visible,draws,scan])b.dispose();
  }};
 }
 function unbind(old){
  old.sub.setIndirectDrawBuffer(null,0,old.main);
  if(old.other!=null)old.sub.setIndirectDrawBuffer(null,0,old.other);
 }
 function restore(mesh){
  const old=bindings.get(mesh);
  mesh.forestBinding?.bind(null);
  if(!old)return;
  unbind(old);
  if(!shared)engine.updateDynamicVertexBuffer(mesh.getVertexBuffer('world0').getBuffer(),
   old.buffer.array.subarray(0,mesh.forcedInstanceCount*stride),0);
  bindings.delete(mesh);mesh.forestCompacted=false;
 }
 function add(mesh,page,extraView){
  const buffer=page.geometry.buffer,u=page.material.uniforms,count=mesh.forcedInstanceCount;
  if(extraView||page.level>3||buffer.stride!==stride||buffer.count!==capacity||!(count>=128&&count<=capacity)||
     mesh.subMeshes.length!==1||!mesh.subMeshes[0].setIndirectDrawBuffer||pending.length>=pages)return restore(mesh);
  const first=pending[0]?.u;
  for(const key of keys){
   const value=u?.[key]?.value;
   if(!Number.isFinite(value)||value<=0||(first&&first[key].value!==value))return restore(mesh);
  }
  pending.push({mesh,buffer,u,count,level:page.level});
 }
 function submit(target,mirror,hierarchy){
  if(!pending.length)return;
  const camera=target?.activeCamera,water=mirror?.active?mirror.target:null;
  const encoder=engine._renderEncoder;
  const fallback=()=>{for(const {mesh} of pending)restore(mesh);pending.length=0;};
  if(!camera?.view||!camera.projection||target.renderPassId==null||!encoder?.copyBufferToBuffer||
    (water&&(!water.activeCamera?.view||!water.activeCamera.projection||water.renderPassId==null)))return fallback();
  gpu??=allocate();
  const {config,stems,visible,draws,plain,depth,emit}=gpu;
  if(hierarchy)depth.setStorageBuffer('cells',hierarchy.cells);
  const useDepth=hierarchy&&depth.isReady();
  const scan=useDepth?depth:plain;
  if(!scan.isReady()||!emit.isReady())return fallback();
  frame++;
  putCamera(data,0,camera);
  if(water)putCamera(data,36,water.activeCamera);
  const {u}=pending[0];
  data[72]=u.growth.value;data[73]=u.lodScale.value;data[74]=u.projection.value;data[75]=water?1:0;
  data[76]=Math.max(.000001,u.density.value);data[77]=u.halfDensity.value;data[78]=u.rangeEnd.value;
  if(useDepth)data.set(hierarchy.projection,80);
  // Protect every resident page first, including those later in draw order.
  for(const slot of slots)if(pending.some(p=>p.buffer===slot.buffer))slot.frame=frame;
  let instances=0;
  for(let i=0;i<pending.length;i++){
   const {mesh,buffer,count}=pending[i];
   let slot=slots.findIndex(s=>s.buffer===buffer);
   if(slot<0){
    for(let j=0;j<slots.length;j++){
     if(slots[j].frame===frame)continue;
     if(!slots[j].buffer){slot=j;break;}
     if(slot<0||slots[j].frame<slots[slot].frame)slot=j;
    }
   }
   slots[slot].frame=frame;
   sourceBytes+=syncSlot(stems,slots[slot],slot,buffer,count,bytes);
   const k=header+i*4;
   words[k]=count;words[k+1]=mesh.subMeshes[0].indexCount;words[k+2]=slot;words[k+3]=pending[i].level;
   instances+=count;
  }
  config.update(data);
  if(!scan.dispatch(pending.length,8)||!emit.dispatch(pending.length,8))return fallback();
  if(useDepth)depthFrames++;
  const main=target.renderPassId,other=water?.renderPassId;
  for(let i=0;i<pending.length;i++){
   const {mesh,buffer,count}=pending[i],sub=mesh.subMeshes[0];
   const size=count*stride*4;
   if(shared)mesh.forestBinding.bind(visible);
   else encoder.copyBufferToBuffer(visible.getBuffer().underlyingResource,i*bytes,
    mesh.getVertexBuffer('world0').getBuffer().underlyingResource,0,size);
   engine.flightGpu?.transfer('far',size,shared);
   const old=bindings.get(mesh);
   if(old&&(old.sub!==sub||old.main!==main||old.other!==other))unbind(old);
   sub.setIndirectDrawBuffer(draws.getBuffer(),i*20,main);
   if(water)sub.setIndirectDrawBuffer(draws.getBuffer(),i*20,other);
   bindings.set(mesh,{sub,main,other,buffer});mesh.forestCompacted=true;
  }
  if(frame%60===1)canvas.dataset.forestFarIndirect=JSON.stringify({frame,pages:pending.length,instances,sourceBytes,depthFrames,shared});
  pending.length=0;
 }
 return {add,submit,get pending(){return pending.length;},dispose(){
  gpu?.dispose();slots.length=pending.length=0;
 }};
}
