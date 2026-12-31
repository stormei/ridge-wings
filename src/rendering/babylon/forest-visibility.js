import {bjorliTrial} from './bjorli10.js';
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {forestOutputFlags,forestOutputSupported} from './forest-output.js';
import {createFarForest} from './forest-far.js';
import {NEAR,MIDDLE,SHIFT,LOCAL_GRASS} from '../../scenery/vegetation/forest-detail.js';

// A bounded working set of the high-vertex near and middle pages. The CPU
// streamer remains authoritative for geography, contact and page lifetime.
const capacity=2048,pages=24,bytes=capacity*64;
export const forestConfigFloats=76+pages*4+4;
export const forestScanSource=(shared,trial=true)=>`
struct View { view:mat4x4f, projection:mat4x4f, eye:vec4f }
struct Params { mainView:View, water:View, lod:vec4f, page:array<vec4u,${pages}>, density:vec4f }
struct Tree { base:vec4f, shape:vec4f, ground:vec4f, time:vec4f }
struct Draw { indices:u32, instances:u32, first:u32, base:i32, offset:u32 }
@group(0) @binding(0) var<storage,read> config:Params;
@group(0) @binding(1) var<storage,read> trees:array<Tree>;
@group(0) @binding(2) var<storage,read_write> visible:array<Tree>;
@group(0) @binding(3) var<storage,read_write> draws:array<Draw>;
var<workgroup> prefix:array<u32,128>;

// Reject only outside the existing vertex shader's padded lateral test
// or beyond a completely faded LOD interval. Retain both dissolve edges.
fn keep(t:Tree,v:View,nearPage:bool)->bool{
 let h=t.base.w*config.lod.x;
 let centre=t.base.xyz+vec3f(0.,h*.5,0.);
 let d=distance(v.eye.xyz,centre);
 ${trial?`// Match the vertex shader's zero-weight region. Leave the entire
 // dissolve and a 2 m guard for camera/float rounding in both views.
 if(config.density.y>0.){
  let r=max(0.,d-2.)/config.density.y;
  if(d>config.density.z+2. || t.ground.w*(1.+r*r*r)>config.density.x*1.001){return false;}
 }
 `:''}let scale=config.lod.y*clamp(sqrt(h*config.lod.z/9800.),.62,1.22);
 let shift=fract(t.shape.y*${SHIFT});
 // Close foliage has species-specific silhouettes. Only reject past the
 // final dissolve, including the longest ground-cover fade in all modes.
 if(nearPage){
  let end=(${NEAR.start+NEAR.width}.+shift*${NEAR.spread}.)*scale;
  if(d>select(end,${LOCAL_GRASS.end}.,t.shape.z>=5.5)+2.){return false;}
  // Keep tangent-plane shrubs and litter. Only upright crowns can use
  // the padded lateral test below, with extra room for near branches.
  ${trial?'if(t.shape.z>=4.5){return true;}':'return true;'}
 }
 let clip=v.projection*(v.view*vec4f(centre,1.));
 let extent=2.*h+select(4.,8.,nearPage)*t.shape.x*config.lod.x+2.;
 let axes=abs(vec2f(v.projection[0].x,v.projection[1].y));
 if(any(abs(clip.xy)>vec2f(clip.w+2.)+extent*(axes+abs(v.projection[2].xy)+1.))){return false;}
 if(nearPage){return true;}
 let lo=(${NEAR.start}.+shift*${NEAR.spread}.)*scale;
 let hi=(${MIDDLE.start+MIDDLE.width}.+shift*${MIDDLE.spread}.)*scale*(1.+t.time.y);
 return d+2.>=lo && d<=hi+2.;
}

// One workgroup per page. Each lane owns 16 consecutive stems. Scan
// lane counts to preserve original instance order without global atomics.
@compute @workgroup_size(128)
fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3u){
 let page=config.page[group.x];
 let start=page.z*${capacity}u+lane*16u;
 var mask=0u;
 for(var i=0u;i<16u;i++){
  if(lane*16u+i>=page.x){break;}
  let t=trees[start+i];
  if(keep(t,config.mainView,page.w==1u)||(config.lod.w>0.&&keep(t,config.water,page.w==1u))){mask|=1u<<i;}
 }
 var total=countOneBits(mask);
 prefix[lane]=total;
 for(var step=1u;step<128u;step*=2u){
  workgroupBarrier();
  if(lane>=step){total+=prefix[lane-step];}
  workgroupBarrier();
  prefix[lane]=total;
 }
 var outIndex=group.x*${capacity}u+total-countOneBits(mask);
 for(var i=0u;i<16u;i++){
  if((mask&(1u<<i))!=0u){visible[outIndex]=trees[start+i];outIndex++;}
 }
 if(lane==127u){draws[group.x]=Draw(page.y,total,0u,0,${shared?'group.x*2048u':'0u'});}
}`;

export const forestVisibilityWGSL=forestScanSource(false);

function putCamera(data,offset,camera){
 data.set(camera.view.m,offset);
 data.set(camera.projection.m,offset+16);
 camera.position.toArray(data,offset+32);
}

// Each storage slot is independent of the mesh destination. Only apply a
// delta to the exact predecessor. Reassignment, device buffer replacement
// and skipped publications need a fresh copy of the active rows.
export function syncForestSlot(trees,record,slot,buffer,count,slotBytes=bytes){
 const resource=trees.getBuffer().underlyingResource;
 const same=record.resource===resource&&record.buffer===buffer;
 if(same&&record.version===buffer.version&&record.count>=count)return 0;
 const stride=buffer.stride??16;
 const delta=buffer.delta,base=slot*slotBytes;
 let written=0;
 if(same&&delta&&delta.from===record.version&&delta.to===buffer.version&&
    (record.count>=count||delta.ranges.some(r=>r.start<=record.count*stride&&r.start+r.count>=count*stride))){
  for(const {start,count:length} of delta.ranges){
   trees.update(buffer.array.subarray(start,start+length),base+start*4,length*4);
   written+=length*4;
  }
 }else{
  trees.update(buffer.array,base,count*stride*4);
  written=count*stride*4;
 }
 record.resource=resource;record.buffer=buffer;record.version=buffer.version;record.count=count;
 return written;
}

function instances(mesh){return mesh.forcedInstanceCount||mesh.thinInstanceCount;}
export function createForestVisibility(engine,canvas,extended=true,direct=false){
 if(!engine.getCaps().supportComputeShaders)return null;
 const trial=bjorliTrial().forest;
 const shared=forestOutputSupported(engine,direct);
 const far=extended?createFarForest(engine,canvas,putCamera,syncForestSlot,shared):null;
 const data=new Float32Array(forestConfigFloats),words=new Uint32Array(data.buffer);
 const config=new StorageBuffer(engine,data.byteLength);
 const trees=new StorageBuffer(engine,pages*bytes),visible=new StorageBuffer(engine,pages*bytes,forestOutputFlags(shared));
 const draws=new StorageBuffer(engine,pages*20,Constants.BUFFER_CREATIONFLAG_INDIRECT|3);
 const shader=new ComputeShader('Flight tree visibility',engine,{computeSource:forestScanSource(shared,trial)},
  {bindingsMapping:{config:{group:0,binding:0},trees:{group:0,binding:1},visible:{group:0,binding:2},draws:{group:0,binding:3}}});
 engine.flightGpu?.compute(shader);
 for(const [name,buffer] of Object.entries({config,trees,visible,draws}))shader.setStorageBuffer(name,buffer);
 const keys=['growth','lodScale','projection'];
 if(trial)keys.push('density','halfDensity','rangeEnd');
 const slots=Array.from({length:pages},()=>({})),pending=[];
 const compacted=new WeakMap();
 let frame=0,nearPages=0,sourceBytes=0;
 function unbind(old){
  old.sub.setIndirectDrawBuffer(null,0,old.main);
  if(old.water!=null)old.sub.setIndirectDrawBuffer(null,0,old.water);
 }
 function restore(mesh){
  const old=compacted.get(mesh);
  mesh.forestBinding?.bind(null);
  if(!old)return;
  unbind(old);
  if(!shared)mesh.thinInstancePartialBufferUpdate('matrix',mesh.thinInstanceCount,0);
  mesh.forestCompacted=false;
  compacted.delete(mesh);
 }
 function add(mesh,object,extraView=false){
  if(object.level>1)return far?.add(mesh,object,extraView);
  const g=object.geometry,buffer=g.attributes.baseHeight?.data;
  const near=object.level===0;
  if(extraView||!g.index||!buffer||buffer.stride!==16||(near?nearPages>=8||buffer.count>capacity:buffer.count!==capacity)||instances(mesh)>buffer.count||mesh.subMeshes.length!==1||
     pending.length===pages||instances(mesh)<16)return restore(mesh);
  // The dispatch shares one LOD configuration. A second forest may have
  // different growth or projection settings, especially during site handoff.
  const u=object.material.uniforms,first=pending[0]?.u;
  for(const key of keys){
   const value=u?.[key]?.value;
   if(!Number.isFinite(value)||value<=0||(first&&first[key].value!==value))return restore(mesh);
  }
  if(near)nearPages++;
  pending.push({mesh,buffer,u,near});
 }
 function submit(scenery,mirror,depth){
  far?.submit(scenery,mirror,depth);
  if(!pending.length)return;
  const close=nearPages;nearPages=0;
  const camera=scenery?.activeCamera,water=mirror?.active?mirror.target:null;
  const n=pending.length,encoder=engine._renderEncoder;
  if(!camera?.view||!camera.projection||scenery.renderPassId==null||
     (water&&(!water.activeCamera?.view||!water.activeCamera.projection))||!encoder?.copyBufferToBuffer||!shader.isReady()){
   for(const {mesh} of pending)restore(mesh);
   pending.length=0;return;
  }
  frame++;
  for(const slot of slots)if(pending.some(p=>p.buffer===slot.buffer))slot.frame=frame;
  putCamera(data,0,camera);
  if(water)putCamera(data,36,water.activeCamera);
  const {u}=pending[0];
  if(trial){
   data[76+pages*4]=Math.max(.000001,u.density.value);
   data[77+pages*4]=u.halfDensity.value;
   data[78+pages*4]=u.rangeEnd.value;
  }
  data[72]=u.growth.value;data[73]=u.lodScale.value;data[74]=u.projection.value;data[75]=water?1:0;
  for(let i=0;i<n;i++){
   const {mesh,buffer}=pending[i];
   let slot=slots.findIndex(s=>s.buffer===buffer);
   if(slot<0){
    // Reserve every page needed this frame before evicting the coldest.
    for(let j=0;j<slots.length;j++){
     if(slots[j].frame===frame)continue;
     if(!slots[j].buffer){slot=j;break;}
     if(slot<0||slots[j].frame<slots[slot].frame)slot=j;
    }
    slots[slot]={buffer};
   }
   const record=slots[slot],count=instances(mesh);
   record.frame=frame;
   sourceBytes+=syncForestSlot(trees,record,slot,buffer,count);
   const base=76+i*4;
   words[base]=count;words[base+1]=mesh.subMeshes[0].indexCount;words[base+2]=slot;words[base+3]=Number(pending[i].near);
  }
  config.update(data);
  if(shader.dispatch(n)){
   for(let i=0;i<n;i++){
    const {mesh}=pending[i],sub=mesh.subMeshes[0];
    const size=instances(mesh)*64;
    if(shared)mesh.forestBinding.bind(visible);
    else encoder.copyBufferToBuffer(visible.getBuffer().underlyingResource,i*bytes,
     mesh.getVertexBuffer('world0').getBuffer().underlyingResource,0,size);
    engine.flightGpu?.transfer('near',size,shared);
    const main=scenery.renderPassId,other=water?.renderPassId;
    const old=compacted.get(mesh);
    if(old&&(old.sub!==sub||old.main!==main||old.water!==other))unbind(old);
    sub.setIndirectDrawBuffer(draws.getBuffer(),i*20,main);
    if(water)sub.setIndirectDrawBuffer(draws.getBuffer(),i*20,other);
    mesh.forestCompacted=true;
    compacted.set(mesh,{sub,main,water:other});
   }
   if(frame%60===1)canvas.dataset.forestIndirect=JSON.stringify({frame,pages:n,near:close,sourceBytes,shared});
  }else for(const {mesh} of pending)restore(mesh);
  pending.length=0;
 }
 return {add,submit,shared:level=>shared&&(level<2||extended&&level<4),get needsDepth(){return !!far?.pending;},dispose(){
  far?.dispose();
  for(const b of [config,trees,visible,draws])b.dispose();
  slots.length=pending.length=0;
 }};
}
