import {bjorliTrial} from './bjorli10.js';
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {forestOutputFlags,forestOutputSupported} from './forest-output.js';
import {occlusionSource} from './scenery-depth.js';
import {createFarForest} from './forest-far.js';
import {NEAR,MIDDLE,SHIFT,LOCAL_GRASS,LOCAL_MEADOW,DEBRIS_FADE} from '../../scenery/vegetation/forest-detail.js';

// A bounded working set of the high-vertex near and middle pages. The CPU
// streamer remains authoritative for geography, contact and page lifetime.
const capacity=2048,pages=40,bytes=capacity*64;
export const forestDensityOffset=76+pages*4;
const sideOffset=forestDensityOffset+4;
const previousOffset=sideOffset+8;
export const forestConfigFloats=previousOffset+20;

// Bits 0 and 1 identify the LOD and template family. Upper bits encode a
// conservative radius in 1/1024 crown diameters. Measure each immutable
// mesh once, including maximum growth at the open edge of a stand.
const radii=new WeakMap();
const floorBounds=new WeakMap();
// Limit this fast path to the compact forest-floor templates. Check
// their dimensions once, before relying on the wind and slope envelope.
export function boundedFloor(template){
 if(!template?.attributes?.position?.array)return false;
 if(floorBounds.has(template))return floorBounds.get(template);
 const p=template.attributes.position.array;
 for(let i=0;i<p.length;i+=3){
  if(!(Math.hypot(p[i],p[i+2])<=1&&Math.abs(p[i+1]-.5)<=1)){
   floorBounds.set(template,false);
   return false;
  }
 }
 floorBounds.set(template,true);
 return true;
}
export function crownRadiusBits(template){
 const cached=radii.get(template);
 if(cached!==undefined)return cached;
 const p=template.attributes.position.array;
 let radial=0;
 for(let i=0;i<p.length;i+=3){
  const y=p[i+1];
  if(!(y>=-.036&&y<=1.017))return 0;
  const t=Math.min(1,Math.max(0,(y-.32)/.57));
  const edge=1-t*t*(3-2*t);
  const radius=Math.sqrt(p[i]*p[i]+p[i+2]*p[i+2]);
  // Bark and branch jitter, edge spread, twist scale, then stem lean.
  radial=Math.max(radial,radius*1.155*(1+.37*edge)*1.045+Math.abs(y)*.074);
 }
 const bits=(Math.ceil(radial*1024)+2)<<2;
 radii.set(template,bits);
 return bits;
}

// A group normally writes one complete page. On mirror frames index a
// pair of live-count slices per page inside the same buffer. Fall back to
// the union if firstInstance cannot select slices or a second set won't fit.
export function splitForestViews(words,n,shared,main,water){
 if(!shared||main==null||water==null||main===water)return false;
 let rows=0;
 for(let i=0;i<n;i++)rows+=2*words[76+4*i];
 if(rows>capacity*pages)return false;
 let first=0;
 for(let i=0;i<n;i++){
  const k=76+4*i;
  // Source slots use six bits for the 40 storage pages.
  words[k+2]|=first<<6;
  first+=2*words[k];
 }
 return true;
}


// Project an upright cylinder onto the two pairs of clip planes. Each
// bound covers both signs of the plane, including asymmetric lenses,
// camera roll and the oblique mirror. Cache the coefficients per view.
export function forestSideSupport(out,offset,view,projection){
 for(let i=0;i<2;i++){
  let horizontal=0,vertical=0;
  for(let sign=-1;sign<=1;sign+=2){
   const a=projection[3]+sign*projection[i],b=projection[7]+sign*projection[4+i];
   const c=projection[11]+sign*projection[8+i],d=projection[15]+sign*projection[12+i];
   const x=a*view[0]+b*view[1]+c*view[2]+d*view[3];
   const y=a*view[4]+b*view[5]+c*view[6]+d*view[7];
   const z=a*view[8]+b*view[9]+c*view[10]+d*view[11];
   horizontal=Math.max(horizontal,Math.hypot(x,z));
   vertical=Math.max(vertical,Math.abs(y));
  }
  out[offset+i]=horizontal;
  out[offset+2+i]=vertical;
 }
}
export const forestScanSource=(shared,trial=true,depth=false)=>`
struct View { view:mat4x4f, projection:mat4x4f, eye:vec4f }
struct Params { mainView:View, water:View, lod:vec4f, page:array<vec4u,${pages}>, density:vec4f, mainSides:vec4f, waterSides:vec4f, previous:mat4x4f, viewport:vec4f }
struct Tree { base:vec4f, shape:vec4f, ground:vec4f, time:vec4f }
struct Draw { indices:u32, instances:u32, first:u32, base:i32, offset:u32 }
@group(0) @binding(0) var<storage,read> config:Params;
@group(0) @binding(1) var<storage,read> trees:array<Tree>;
@group(0) @binding(2) var<storage,read_write> visible:array<Tree>;
@group(0) @binding(3) var<storage,read_write> draws:array<Draw>;
${depth?occlusionSource(4,'cylinder'):''}
var<workgroup> prefix:array<u32,128>;

// Keep both dissolve edges. Evaluate the same test for either view.
fn keep(t:Tree,v:View,sides:vec4f,flags:u32,primaryView:bool)->bool{
 let nearPage=(flags&1u)!=0u;
 let botanical=(flags&2u)!=0u;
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
 if(nearPage&&flags==5u&&t.shape.z>=5.5){
  // Match botanical ground-cover dissolves before processing every
  // blade vertex. Two metres protect floating point and camera jitter.
  let grass=${LOCAL_GRASS.end}.*(.78+.22*fract(t.shape.y*39.71));
  let end=select(select(grass,${LOCAL_MEADOW.end}.,t.time.y>.5),${DEBRIS_FADE.end}.,t.shape.z>=7.5);
  if(d>end+2.){return false;}
  let q=v.projection*(v.view*vec4f(centre,1.));
  // Unit footprint times 1.155 jitter plus .074 lean per unit height.
  // Wind shifts at most .49 h horizontally. Slope uses pre-wind radius.
  let r=1.3*t.shape.x*config.lod.x;
  let support=sides.xy*(r+.5*h)+sides.zw*(1.1*h+r*length(t.ground.xy));
  return all(abs(q.xy)<=vec2f(q.w+2.)+support);
 }
 if(nearPage){
  let end=(${NEAR.start+NEAR.width}.+shift*${NEAR.spread}.)*scale;
  if(d>select(end,${LOCAL_GRASS.end}.,t.shape.z>=5.5)+2.){return false;}
  // Keep tangent-plane shrubs and litter. Only upright crowns can use
  // the padded lateral test below, with extra room for near branches.
  ${trial?'if(t.shape.z>=4.5){return true;}':'if(!botanical){return true;}'}
 }
 let clip=v.projection*(v.view*vec4f(centre,1.));
 let width=t.shape.x*config.lod.x;
 var margin:vec2f;
 var radius=0.;
 if(botanical&&flags>=4u){
  // Bound the horizontal diameter multiplier even without ledge vegetation.
  // Vertical shifts are proportional to y*(1-y). The worst downward
  // coefficient is 1.16, giving y >= -.006 inside the unit interval.
  // End caps extend to -.036/1.017 with at most .011 additional shift.
  let spread=select(select(1.,1.15,t.shape.z==1.),1.356,t.shape.z>=2.);
  let reach=f32(flags>>2u)*(1./1024.)*spread;
  radius=reach*width+.04*h;
  margin=sides.xy*radius+sides.zw*(.55*h);
 }else if(botanical){
  // Independent radial and vertical support includes wind, lean and
  // open-edge growth. Retain two clip units for numerical error.
  margin=sides.xy*(2.35*width+.04*h)+sides.zw*(.78*h);
 }else{
  let extent=2.*h+select(4.,8.,nearPage)*width+2.;
  let axes=abs(vec2f(v.projection[0].x,v.projection[1].y));
  margin=extent*(axes+abs(v.projection[2].xy)+1.);
 }
 if(any(abs(clip.xy)>vec2f(clip.w+2.)+margin)){return false;}
 if(nearPage){return true;}
 let lo=(${NEAR.start}.+shift*${NEAR.spread}.)*scale;
 let hi=(${MIDDLE.start+MIDDLE.width}.+shift*${MIDDLE.spread}.)*scale*(1.+t.time.y);
 if(d+2.<lo||d>hi+2.){return false;}
 ${depth?`// Only the original view can use its previous depth. Use a cylinder
 // enclosing the entire animated crown, including both dissolve edges.
 if(primaryView&&radius>0.&&clip.w>300.){
  return !occluded(vec4f(centre,1.),vec3f(radius,0.,0.),vec3f(0.,.55*h,0.),vec3f(0.,0.,radius));
 }`:''}
 return true;
}

// One workgroup per page. Each lane owns 16 consecutive stems. Scan
// lane counts to preserve original instance order without global atomics.
@compute @workgroup_size(128)
fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3u){
 let page=config.page[group.x];
 let start=(page.z&63u)*${capacity}u+lane*16u;
 let split=config.lod.w>1.;
 let reflection=group.y!=0u;
 let first=select(group.x*${capacity}u,(page.z>>6u)+group.y*page.x,split);
 var mask=0u;
 for(var i=0u;i<16u;i++){
  if(lane*16u+i>=page.x){break;}
  let t=trees[start+i];
  let primary=!reflection&&keep(t,config.mainView,config.mainSides,page.w,true);
  let mirror=reflection||(!split&&config.lod.w>0.);
  if(primary||(mirror&&keep(t,config.water,config.waterSides,page.w,false))){mask|=1u<<i;}
 }
 var total=countOneBits(mask);
 prefix[lane]=total;
 for(var step=1u;step<128u;step*=2u){
  workgroupBarrier();
  if(lane>=step){total+=prefix[lane-step];}
  workgroupBarrier();
  prefix[lane]=total;
 }
 var outIndex=first+total-countOneBits(mask);
 for(var i=0u;i<16u;i++){
  if((mask&(1u<<i))!=0u){visible[outIndex]=trees[start+i];outIndex++;}
 }
 if(lane==127u){draws[group.x+group.y*${pages}u]=Draw(page.y,total,0u,0,${shared?'first':'0u'});}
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
 const fitted=new URLSearchParams(globalThis.location?.search).get('treeCull')!=='0';
 const shared=forestOutputSupported(engine,direct);
 const far=extended?createFarForest(engine,canvas,putCamera,syncForestSlot,shared):null;
 const data=new Float32Array(forestConfigFloats),words=new Uint32Array(data.buffer);
 const config=new StorageBuffer(engine,data.byteLength);
 const trees=new StorageBuffer(engine,pages*bytes),visible=new StorageBuffer(engine,pages*bytes,forestOutputFlags(shared));
 const draws=new StorageBuffer(engine,pages*20*(shared&&fitted?2:1),Constants.BUFFER_CREATIONFLAG_INDIRECT|3);
 function pipeline(depth){
  const bindingsMapping={config:{group:0,binding:0},trees:{group:0,binding:1},visible:{group:0,binding:2},draws:{group:0,binding:3}};
  if(depth)bindingsMapping.cells={group:0,binding:4};
  const shader=new ComputeShader(depth?'Flight tree occlusion':'Flight tree visibility',engine,
   {computeSource:forestScanSource(shared,trial,depth)},{bindingsMapping});
  engine.flightGpu?.compute(shader);
  for(const [name,buffer] of Object.entries({config,trees,visible,draws}))shader.setStorageBuffer(name,buffer);
  return shader;
 }
 const plain=pipeline(false);
 const occlusion=extended&&fitted&&new URLSearchParams(globalThis.location?.search).get('treeDepth')!=='0'?pipeline(true):null;
 const keys=['growth','lodScale','projection'];
 if(trial)keys.push('density','halfDensity','rangeEnd');
 const slots=Array.from({length:pages},()=>({})),pending=[];
 const floor=[];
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
  const botanical=g.template?.botanical===true;
  // Each close botanical stem carries thousands of vertices. Keep even
  // singleton pages on the shared stream as the pack grows or shrinks,
  // avoiding transitions to private buffers at the old four-stem cutoff.
  const understorey=near&&shared&&fitted&&!botanical&&buffer?.count===1024&&
   object.material.userData?.botanical&&boundedFloor(g.template);
  const minimum=botanical&&near?(shared?1:4):16;
  if(extraView||!g.index||!buffer||buffer.stride!==16||(near?(!understorey&&nearPages>=(botanical?24:8))||buffer.count>capacity:buffer.count!==capacity)||instances(mesh)>buffer.count||mesh.subMeshes.length!==1||
     pending.length===pages||instances(mesh)<minimum)return restore(mesh);
  // The dispatch shares one LOD configuration. A second forest may have
  // different growth or projection settings, especially during site handoff.
  const u=object.material.uniforms,first=pending[0]?.u??floor[0]?.u;
  for(const key of keys){
   const value=u?.[key]?.value;
   if(!Number.isFinite(value)||value<=0||(first&&first[key].value!==value))return restore(mesh);
  }
  // Schedule these last so a patch of grass cannot displace a crown.
  if(understorey){
   if(floor.length>=8)return restore(mesh);
   floor.push({mesh,buffer,u,flags:5});
   return;
  }
  if(near)nearPages++;
  const flags=Number(near)|(botanical?2:0)|(botanical&&fitted?crownRadiusBits(g.template):0);
  pending.push({mesh,buffer,u,flags});
 }
 function submit(scenery,mirror,depth){
  far?.submit(scenery,mirror,depth);
  for(const entry of floor){
   if(pending.length<pages){pending.push(entry);nearPages++;}
   else restore(entry.mesh);
  }
  floor.length=0;
  if(!pending.length)return;
  if(depth&&occlusion)occlusion.setStorageBuffer('cells',depth.cells);
  const shader=depth&&occlusion?.isReady()?occlusion:plain;
  if(shader===occlusion)data.set(depth.projection,previousOffset);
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
  forestSideSupport(data,sideOffset,camera.view.m,camera.projection.m);
  if(water){
   putCamera(data,36,water.activeCamera);
   forestSideSupport(data,sideOffset+4,water.activeCamera.view.m,water.activeCamera.projection.m);
  }
  const {u}=pending[0];
  if(trial){
   data[forestDensityOffset]=Math.max(.000001,u.density.value);
   data[forestDensityOffset+1]=u.halfDensity.value;
   data[forestDensityOffset+2]=u.rangeEnd.value;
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
   words[base]=count;words[base+1]=mesh.subMeshes[0].indexCount;words[base+2]=slot;words[base+3]=pending[i].flags;
  }
  const split=splitForestViews(words,n,shared&&fitted,scenery.renderPassId,water?.renderPassId);
  if(split)data[75]=2;
  config.update(data);
  if(shader.dispatch(n,split?2:1)){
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
    if(water)sub.setIndirectDrawBuffer(draws.getBuffer(),(i+(split?pages:0))*20,other);
    mesh.forestCompacted=true;
    compacted.set(mesh,{sub,main,water:other});
   }
   if(frame%60===1)canvas.dataset.forestIndirect=JSON.stringify({frame,pages:n,near:close,sourceBytes,shared,split,depth:shader===occlusion});
  }else for(const {mesh} of pending)restore(mesh);
  pending.length=0;
 }
 return {add,submit,shared:level=>shared&&(level<2||extended&&level<4),get needsDepth(){return !!far?.pending;},dispose(){
  far?.dispose();
  for(const b of [config,trees,visible,draws])b.dispose();
  slots.length=pending.length=0;
 }};
}
