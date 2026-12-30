import {createDepthHierarchy,occlusionWGSL} from './scenery-depth.js';
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// One workgroup per landscape draw. Preserve the original order, indices,
// colours and shared geometry. Other render passes retain the full draw.
const capacity=128,units=256,slotFloats=units*16,header=44,drawFloats=28;
const visibilitySource=hiz=>`
struct Batch { world:mat4x4f, sphere:vec4f, info:vec4u, hole:vec4f }
struct Config { planes:array<vec4f,6>, previous:mat4x4f, viewport:vec4f, batches:array<Batch> }
struct Draw { indices:u32, instances:u32, first:u32, base:i32, offset:u32 }
@group(0) @binding(0) var<storage,read> config:Config;
@group(0) @binding(1) var<storage,read> rows:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> draws:array<Draw>;
var<workgroup> lo:atomic<u32>;
var<workgroup> hi:atomic<u32>;

${hiz?occlusionWGSL:''}
fn inside(m:mat4x4f,c:vec3f,e:vec3f)->bool{
 let p=m*vec4f(c,1.);
 let x=m[0].xyz*e.x;
 let y=m[1].xyz*e.y;
 let z=m[2].xyz*e.z;
 for(var i=0u;i<6u;i++){
  let f=config.planes[i];
  let r=abs(dot(x,f.xyz))+abs(dot(y,f.xyz))+abs(dot(z,f.xyz));
  // Guard against projection jitter and rounding of regional coordinates.
  if(dot(f,p)< -r-8.){return false;}
 }
 return ${hiz?'!occluded(p,x,y,z)':'true'};
}
@compute @workgroup_size(64)
fn main(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
 let b=config.batches[group.x];
 let start=b.info.x*1024u;
 let size=b.info.y;
 let count=b.info.z;
 let step=b.info.w;
 if(lane==0u){atomicStore(&lo,size);atomicStore(&hi,0u);}
 workgroupBarrier();
 var low=size;
 var high=0u;
 for(var i=lane;i<size;i+=64u){
  var keep=false;
  if(step==0u){
   let k=start+i*4u;
   let instance=mat4x4f(rows[k],rows[k+1u],rows[k+2u],rows[k+3u]);
   keep=inside(b.world*instance,b.sphere.xyz,vec3f(b.sphere.w));
  }else{
   let k=start+i*2u;
   let c=rows[k].xyz;
   let e=rows[k+1u].xyz+vec3f(b.sphere.w);
   // Static terrain uses the world XZ clipmap hole. All other batches
   // have an inverted rectangle.
   let covered=all(c.xz-e.xz>b.hole.xy)&&all(c.xz+e.xz<b.hole.zw);
   keep=!covered&&inside(b.world,c,e);
  }
  if(keep){low=min(low,i);high=i+1u;}
 }
 if(high>0u){atomicMin(&lo,low);atomicMax(&hi,high);}
 workgroupBarrier();
 if(lane==0u){
  let end=atomicLoad(&hi);
  if(step==0u){
   // firstInstance stays zero even without indirect-first-instance support.
   draws[group.x]=Draw(count,end,0u,0,0u);
  }else if(step==1u&&end>0u){
   // Packed ring bands may contain shoreline gaps and vary in length.
   let first=u32(rows[start+atomicLoad(&lo)*2u].w);
   let last=u32(rows[start+end*2u-1u].w);
   draws[group.x]=Draw(last-first,1u,first,0,0u);
  }else if(end>0u){
   let first=atomicLoad(&lo)*step;
   draws[group.x]=Draw(min(end*step,count)-first,1u,first,0,0u);
  }else{draws[group.x]=Draw(0u,0u,0u,0,0u);}
 }
}`;

export const sceneryVisibilityWGSL=visibilitySource(false);

// Build local-space bounds once per position revision. A block includes
// whole triangles, even when the final block is shorter than the others.
export function indexBlocks(positions,indices){
 const step=3*Math.max(64,Math.ceil(indices.length/(3*units)));
 const size=Math.ceil(indices.length/step),data=new Float32Array(size*8);
 for(let i=0;i<size;i++){
  const end=Math.min(indices.length,(i+1)*step);
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  for(let j=i*step;j<end;j++){
   const k=indices[j]*3,a=positions[k],b=positions[k+1],c=positions[k+2];
   x=Math.min(x,a);y=Math.min(y,b);z=Math.min(z,c);
   X=Math.max(X,a);Y=Math.max(Y,b);Z=Math.max(Z,c);
  }
  const o=i*8;
  data[o]=(X+x)*.5;data[o+1]=(Y+y)*.5;data[o+2]=(Z+z)*.5;
  data[o+4]=(X-x)*.5;data[o+5]=(Y-y)*.5;data[o+6]=(Z-z)*.5;
 }
 return {size,step,data};
}

// One contiguous range per occupied row band. Offsets are exact in f32
// up to 2^24 indices. Reuse the padded grid bounds, including shared edges.
export function packedTerrainRows({boxes,visible,bands,width}){
 const data=new Float32Array(width*8);
 let size=0;
 for(let row=0;row<width;row++){
  if(bands[row]===bands[row+1])continue;
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  for(let i=row*width;i<(row+1)*width;i++){
   if(!visible[i])continue;
   const {min,max}=boxes[i];
   x=Math.min(x,min.x);y=Math.min(y,min.y);z=Math.min(z,min.z);
   X=Math.max(X,max.x);Y=Math.max(Y,max.y);Z=Math.max(Z,max.z);
  }
  const k=size++*8;
  data[k]=(x+X)*.5;data[k+1]=(y+Y)*.5;data[k+2]=(z+Z)*.5;data[k+3]=bands[row];
  data[k+4]=(X-x)*.5;data[k+5]=(Y-y)*.5;data[k+6]=(Z-z)*.5;data[k+7]=bands[row+1];
 }
 return {size,data};
}

export function createSceneryVisibility(engine,canvas,probe=false,hiz=false){
 if(!engine.getCaps().supportComputeShaders)return null;
 const data=new Float32Array(header+capacity*drawFloats),words=new Uint32Array(data.buffer);
 const config=new StorageBuffer(engine,data.byteLength);
 const rows=new StorageBuffer(engine,capacity*slotFloats*4);
 const draws=new StorageBuffer(engine,capacity*20,Constants.BUFFER_CREATIONFLAG_INDIRECT|3);
 function makeShader(depth,output){
  const bindingsMapping={config:{group:0,binding:0},rows:{group:0,binding:1},draws:{group:0,binding:2}};
  if(depth)bindingsMapping.cells={group:0,binding:3};
  const shader=new ComputeShader(depth?'Scenery occlusion':'Scenery visibility',engine,
   {computeSource:visibilitySource(depth)},{bindingsMapping});
  engine.flightGpu?.compute(shader);
  shader.setStorageBuffer('config',config);
  shader.setStorageBuffer('rows',rows);
  shader.setStorageBuffer('draws',output);
  return shader;
 }
 const shader=makeShader(false,draws);
 const occlusion=hiz&&makeShader(true,draws);
 const hierarchy=hiz?createDepthHierarchy(engine,config,occlusion):null;
 const reference=probe&&hiz?new StorageBuffer(engine,capacity*20):null;
 const compare=reference&&makeShader(false,reference);
 let depthFrames=0;
 const clip=Matrix.Identity(),planes=Frustum.GetPlanes(clip);
 const pending=[],bound=[],slots=Array.from({length:capacity},()=>({frame:-1}));
 const cache=new WeakMap();
 let frame=0,resource,serial=0;
 function add(mesh,part,bands){
  const g=part.geometry,n=bands?bands.count:g.index.count;
  if(bands&&(bands.width>units||bands.bands[0]!==0||bands.bands[bands.width]!==n||n>16777216||part.instances))return;
  if(pending.length>=capacity||g.activeIndices!==undefined||g.dynamicFields||
     n%3||mesh.subMeshes.length!==1||part.material.transparent)return;
  const sub=mesh.subMeshes[0];
  if(sub.indexStart!==0||sub.indexCount!==n||!sub.setIndirectDrawBuffer)return;
  if(part.instances){
   if(part.count<16||part.count>units||!g.boundingSphere)return;
  }else if(n<768||(!bands&&n>393216))return;
  pending.push({part,sub,bands});
 }
 function clear(){
  for(const {sub,pass} of bound)sub.setIndirectDrawBuffer(null,0,pass);
  bound.length=0;
 }
 // Only the diagnostic run reads results. Flight never waits for a count.
 let reading=false,disposed=false;
 function sample(n,active){
  if(reading)return;
  const at=frame;
  let input=0;
  for(let i=0;i<n;i++){
   const j=header+i*drawFloats+20;
   input+=words[j+2]*(words[j+3]?1:words[j+1]);
  }
  reading=true;
  const read=buffer=>buffer.read(0,n*20,new Uint32Array(n*5));
  const matched=active&&compare.dispatch(n);
  Promise.all([read(draws),matched?read(reference):null]).then(([result,baseline])=>{
   if(disposed)return;
   let kept=0,frustum=0;
   for(let i=0;i<n;i++)kept+=result[i*5]*result[i*5+1];
   if(baseline)for(let i=0;i<n;i++)frustum+=baseline[i*5]*baseline[i*5+1];
   canvas.dataset.sceneryProbe=JSON.stringify({frame:at,input,kept,frustum:baseline?frustum:undefined});
  }).catch(()=>{if(!disposed)canvas.dataset.sceneryProbe='null';}).finally(()=>{reading=false;});
 }
 function submit(target,sequence,terrain,forestNeedsDepth=false){
  clear();
  const pass=target?.renderPassId;
  const camera=target?.activeCamera;
  if((!pending.length&&!(forestNeedsDepth&&hierarchy))||pass==null||!camera?.view||!camera.projection||!shader.isReady()){
   pending.length=0;return;
  }
  frame++;
  // The terrain pass may have its own subpixel jitter and off-axis lens.
  camera.view.multiplyToRef(camera.projection,clip);
  Frustum.GetPlanesToRef(clip,planes,true);
  for(let i=0;i<6;i++){
   const p=planes[i];
   p.normal.toArray(data,i*4);data[i*4+3]=p.d;
  }
  const storage=rows.getBuffer().underlyingResource;
  if(resource!==storage){
   resource=storage;
   for(const s of slots)s.token=0;
  }
  // Pin active slots first so a new building cannot evict a road still
  // needed by this dispatch. Slots never retain the scene or CPU arrays.
  for(const item of pending){
   const prior=cache.get(item.part);
   if(prior&&slots[prior.slot].token===prior.token){
    item.record=prior;slots[prior.slot].frame=frame;
   }
  }
  let used=0,rebuilt=0,blocks=0,instances=0,rings=0;
  for(const item of pending){
   const {part,bands}=item,g=part.geometry,inst=part.instances;
   const pos=g.attributes.position,idx=g.index;
   let r=item.record;
   if(!r){
    let slot=0;
    for(let i=1;i<capacity;i++)if(slots[i].frame<slots[slot].frame)slot=i;
    r={slot,token:++serial};slots[slot].token=r.token;slots[slot].frame=frame;
    cache.set(part,r);
   }
   const base=r.slot*slotFloats*4;
   if(inst){
    if(r.step!==0||r.array!==inst.array||r.version!==inst.version||part.count>r.size){
     rows.update(inst.array,base,part.count*64);
     r.version=inst.version;r.array=inst.array;r.size=part.count;r.step=0;
    }
    instances+=part.count;
   }else if(bands){
    if(r.step!==1||r.bands!==bands){
     const b=packedTerrainRows(bands);
     if(!b.size)continue;
     rows.update(b.data,base,b.size*32);
     r.bands=bands;r.size=b.size;r.step=1;
    }
    rings++;
   }else if(!(r.step>1)||r.pos!==pos||r.version!==pos.version||r.idx!==idx||r.revision!==idx.version){
    // A streaming burst falls back to the complete draw until its turn.
    if(rebuilt&&rebuilt+idx.count>98304)continue;
    const b=indexBlocks(pos.array,idx.array);
    rows.update(b.data,base,b.data.byteLength);
    r.pos=pos;r.version=pos.version;r.idx=idx;r.revision=idx.version;
    r.step=b.step;r.size=b.size;rebuilt+=idx.count;
   }
   const offset=header+used*drawFloats;
   data.set(part.world.m,offset);
   if(inst){
    const {center,radius}=g.boundingSphere;
    data[offset+16]=center.x;data[offset+17]=center.y;data[offset+18]=center.z;data[offset+19]=radius;
   }else{
    blocks+=r.size;
    // Static terrain vertex displacement also expands the occlusion box.
    data[offset+19]=part.userData?.terrainPadding??0;
   }
   words[offset+20]=r.slot;words[offset+21]=inst?part.count:r.size;
   words[offset+22]=bands?bands.count:idx.count;words[offset+23]=r.step;
   const clip=part.userData?.baseTerrain?part.material.userData:null;
   const a=clip?.clipMin,b=clip?.clipMax;
   if(a&&b){
    data[offset+24]=a.x+2;data[offset+25]=a.y+2;
    data[offset+26]=b.x-2;data[offset+27]=b.y-2;
   }else{
    data[offset+24]=data[offset+25]=1;
    data[offset+26]=data[offset+27]=-1;
   }
   pending[used++]=item;
  }
  let depth;
  if(used||forestNeedsDepth){
   const ready=hierarchy?.update(target,clip,sequence,terrain,data);
   config.update(data,0,(header+used*drawFloats)*4);
   if(ready)depth=hierarchy.dispatch(data);
   if(!used){pending.length=0;return depth;}
   const active=!!(depth&&occlusion.dispatch(used));
   if(active)depthFrames++;
   if(active||shader.dispatch(used)){
    for(let i=0;i<used;i++){
     const {sub}=pending[i];
     sub.setIndirectDrawBuffer(draws.getBuffer(),i*20,pass);
     bound.push({sub,pass});
    }
    if(probe&&frame%60===1)sample(used,active);
    if(frame%60===1)canvas.dataset.sceneryIndirect=JSON.stringify({frame,depthFrames,draws:used,blocks,instances,rebuilt,rings});
   }
  }
  pending.length=0;
  return depth;
 }
 return {add,submit,dispose(){
  disposed=true;clear();pending.length=slots.length=0;
  hierarchy?.dispose();reference?.dispose();
  config.dispose();rows.dispose();draws.dispose();
 }};
}
