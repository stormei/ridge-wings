import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {forestPageBytes,forestRetention} from './forest-residency.js';

// The crown, trunk and ground-cover templates are immutable across all banks.
// Babylon counts one owning vertex view per page. Index and instance buffers
// remain page-local so releasing an old bank cannot change the active draw.
export function createForestBuffers(scene){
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
   mesh.thinInstanceSetBuffer('matrix',buffer.array,buffer.stride,false);
   const world=scene.flightBudget?.world;
   if(world)world.stats.forestUploadBytes+=buffer.array.byteLength;
  }else if(state.version!==buffer.version||count>mesh.thinInstanceCount){
   // The compute compactor owns its destination until its fallback restores
   // the live prefix. Direct draws upload just appended or corrected rows.
   let first=0,last=count;
   if(buffer.updateRanges.length){
    first=count;last=0;
    for(const {start,count:length} of buffer.updateRanges){
     first=Math.min(first,Math.floor(start/buffer.stride));
     last=Math.max(last,Math.ceil((start+length)/buffer.stride));
    }
   }
   if(!mesh.forestCompacted&&last>first){
    mesh.thinInstancePartialBufferUpdate('matrix',last-first,first);
    const world=scene.flightBudget?.world;
    if(world)world.stats.forestUploadBytes+=(last-first)*buffer.stride*buffer.array.BYTES_PER_ELEMENT;
   }
  }
  buffer.clearUpdateRanges();
  state.version=buffer.version;
  mesh.thinInstanceCount=count;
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
 const {scene}=renderer,upload=createForestBuffers(scene);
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
    if(page.level===0||page.level===1)forestVisibility?.add(mesh,page);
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
 return {groups,add:group=>groups.add(group),remove,submit,shadowPages,dispose(){
  for(const group of groups)remove(group);
 }};
}
