import {createForestBinding} from './forest-output.js';
import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {forestPageBytes,forestRetention} from './forest-residency.js';

// The crown, trunk and ground-cover templates are immutable across all banks.
// Pages own their indices and any private instance streams. Compacted
// pages borrow the compute output for the lifetime of the visibility pass.
export function createForestBuffers(scene,visibility){
 const streams=new WeakMap(),states=new WeakMap();
 return function upload(mesh,page){
  const {template,buffer,instanceCount:count}=page.geometry;
  if(!count)return false;
  let state=states.get(mesh);
  if(!state){
   const geometry=new Geometry(Geometry.RandomId(),scene);
   geometry.applyToMesh(mesh);
   mesh.doNotSyncBoundingInfo=true;
   mesh.alwaysSelectAsActiveMesh=true;
   mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
   state={geometry,versions:{}};
   states.set(mesh,state);
  }
  const {geometry,versions}=state;
  for(const kind in template.attributes){
   const attr=template.attributes[kind];
   if(versions[kind]===attr.version)continue;
   let stream=streams.get(attr);
   if(!stream||stream.buffer.isDisposed||stream.version!==attr.version){
    stream={buffer:new Buffer(scene.getEngine(),attr.array,false,attr.itemSize),version:attr.version};
    streams.set(attr,stream);
   }
   geometry.setVerticesBuffer(new VertexBuffer(scene.getEngine(),stream.buffer,kind,{
    size:attr.itemSize,stride:attr.itemSize,takeBufferOwnership:true
   }),template.attributes.position.count);
   versions[kind]=attr.version;
  }
  if(state.version===undefined){
   geometry.setIndices(template.index.array,template.attributes.position.count);
   if(visibility?.shared?.(page.level)){
    mesh.forestBinding=createForestBinding(mesh,buffer);
   }else if(buffer.stride===14){
    // Three vec4 attributes and a vec2 for arrival and LOD boost. Each
    // owning view releases its reference when Babylon retires this page.
    const engine=scene.getEngine();
    state.stream=new Buffer(engine,buffer.array,true,buffer.stride,false,true);
    for(let i=0;i<4;i++){
     geometry.setVerticesBuffer(new VertexBuffer(engine,state.stream,'world'+i,{
      instanced:true,stride:buffer.stride,offset:i*4,size:i===3?2:4,takeBufferOwnership:true
     }),template.attributes.position.count);
    }
   }else mesh.thinInstanceSetBuffer('matrix',buffer.array,buffer.stride,false);
   const world=scene.flightBudget?.world;
   if(world&&!mesh.forestBinding)world.stats.forestUploadBytes+=buffer.array.byteLength;
  }else if(state.version!==buffer.version||count>state.count){
   // The compute compactor owns its destination until its fallback restores
   // the live prefix. Direct draws upload just appended or corrected rows.
   const ranges=buffer.updateRanges.length?buffer.updateRanges:[{start:0,count:count*buffer.stride}];
   // The compute source has its own lifetime. Publish the version pair
   // before clearing the direct draw queue, even for a compacted mesh.
   if(page.level<=1||mesh.forestCompacted)buffer.delta={from:state.version,to:buffer.version,ranges};
   if(mesh.forestBinding)state.stream=mesh.forestBinding.privateStream;
   if(!mesh.forestCompacted&&(!mesh.forestBinding||state.stream)){
    const world=scene.flightBudget?.world;
    for(const r of ranges){
     const first=r.start/buffer.stride,rows=r.count/buffer.stride;
     if(state.stream){
      scene.getEngine().updateDynamicVertexBuffer(state.stream.getBuffer(),
       buffer.array.subarray(r.start,r.start+r.count),r.start*4);
     }else mesh.thinInstancePartialBufferUpdate('matrix',rows,first);
     if(world)world.stats.forestUploadBytes+=r.count*4;
    }
   }
  }
  if(buffer.delta?.ranges===buffer.updateRanges)buffer.updateRanges=[];
  buffer.clearUpdateRanges();
  state.version=buffer.version;
  state.count=count;
  if(state.stream||mesh.forestBinding)mesh.forcedInstanceCount=count;
  else mesh.thinInstanceCount=count;
  return true;
 };
}

function active(group,root){
 for(let node=group;node;node=node.parent){
  if(node.visible===false)return false;
  if(node===root)return true;
 }
 return false;
}

export function createForestLayer(renderer){
 const {scene}=renderer,upload=createForestBuffers(scene,renderer.forestVisibility);
 const groups=new Set(),entries=new Map();
 const retention=renderer.policy.resident?forestRetention():null;
 function release(page){
  entries.get(page)?.mesh.dispose();
  entries.delete(page);
 }
 function remove(group){
  for(const page of group.children)release(page);
  groups.delete(group);
 }
 function stage(page){
  // Never allocate speculative meshes or overwrite the active draw bank.
  const entry=entries.get(page);
  if(!entry||page.visible||entry.mesh.isVisible||entry.pageGeometry!==page.geometry)return;
  const stats=scene.flightBudget?.world?.stats;
  const before=stats?.forestUploadBytes;
  upload(entry.mesh,page);
  if(stats)stats.stagedForestBytes=(stats.stagedForestBytes??0)+stats.forestUploadBytes-before;
 }
 function submit(root,camera){
  const {frame,forestVisibility,lakeMirror}=renderer;
  if(camera.layers.mask&1)for(const group of groups){
   if(!active(group,root))continue;
   for(const page of group.children){
    if(!page.visible)continue;
    let entry=entries.get(page);
    if(!entry){
     const mesh=new Mesh(page.name,scene);
     mesh.isPickable=false;
     mesh.layerMask=scene.defaultRenderableLayerMask;
     mesh.alphaIndex=page.level===4?0:2;
     if(page.level<4)mesh.forestTier=page.level+1;
     // Regional coordinates have already been transformed at packing time.
     mesh.freezeWorldMatrix(Matrix.Identity());
     entry={mesh,pageGeometry:page.geometry,pageBytes:forestPageBytes(page)};
     entries.set(page,entry);
    }
    const {mesh}=entry;
    entry.lastSeen=frame;
    mesh.material=renderer.materials.get(page.material,page);
    mesh.isVisible=upload(mesh,page);
    if(!mesh.isVisible)continue;
    if(page.level<4)forestVisibility?.add(mesh,page);
    if(page.level!==4&&lakeMirror?.active)lakeMirror.draws.push(mesh);
    renderer.mePass?.add(mesh,page);
   }
  }
  retention?.begin();
  for(const [page,entry] of entries){
   const age=frame-entry.lastSeen;
   if(!age)continue;
   entry.mesh.isVisible=false;
   if(age>180&&!retention?.retain(page,entry,root,age))release(page);
  }
 }
 function* shadowPages(root){
  for(const group of groups)if(active(group,root)){
   for(const page of group.children)if(page.visible&&page.level===4)yield page;
  }
 }
 return {groups,add:group=>groups.add(group),remove,stage,submit,shadowPages,dispose(){
  for(const group of groups)remove(group);
 }};
}
