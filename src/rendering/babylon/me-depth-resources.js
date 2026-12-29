import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

// Only the immutable packed position stream may cross camera boundaries.
// Compare the final float32 bytes at construction, including any local bake.
// Each Geometry owns a separate vertex view and mutable index buffer.
const pools=new WeakMap();
function sameWords(a,b){
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
 return true;
}

export function bindDepthResources(mesh,positions,side,override){
 const scene=mesh.getScene(),engine=scene.getEngine();
 let pool=pools.get(scene);
 if(!pool){
  pool={streams:new Map(),shadows:new Map()};
  pools.set(scene,pool);
 }
 const words=new Uint32Array(positions.buffer,positions.byteOffset,positions.length);
 let bucket=pool.streams.get(words.length);
 if(!bucket)pool.streams.set(words.length,bucket=new Set());
 let stream;
 for(const candidate of bucket){
  if(sameWords(candidate.words,words)){stream=candidate;break;}
 }
 if(!stream){
  stream={words,buffer:new Buffer(engine,positions,false,3),users:0};
  bucket.add(stream);
 }
 const stats=scene.flightProfile?.depthResources;
 if(stats){
  stats.bindings++;
  if(stream.users)stats.reusedPositionBytes+=positions.byteLength;
  else stats.createdPositionBytes+=positions.byteLength;
 }
 stream.users++;
 const view=new VertexBuffer(engine,stream.buffer,'position',{stride:3,size:3,takeBufferOwnership:true});
 mesh.setVerticesBuffer(view,true,positions.length/3);

 // Eye shaders belong to the temporal pass. Only ordinary shadow materials
 // with identical winding and culling are interchangeable.
 let shadow;
 if(override)mesh.material=override;
 else{
  shadow=pool.shadows.get(side);
  if(!shadow){
   const material=new Material('Me rigid shadow',scene);
   material.backFaceCulling=side!==Mesh.DOUBLESIDE;
   material.cullBackFaces=side!==Mesh.BACKSIDE;
   shadow={material,users:0};
   pool.shadows.set(side,shadow);
  }
  if(stats&&!shadow.users)stats.shadowMaterials++;
  shadow.users++;
  mesh.material=shadow.material;
 }
 mesh.onDisposeObservable.addOnce(()=>{
  // Babylon reference-counts the buffer through the vertex views.
  if(!--stream.users){
   bucket.delete(stream);
   if(!bucket.size)pool.streams.delete(stream.words.length);
  }
  if(shadow&&!--shadow.users){
   pool.shadows.delete(side);
   shadow.material.dispose();
  }
 });
}

// Depth shaders consume only position. Colour meshes still need separate
// vertices at UV seams and hard edges. Work on the final float32 words so
// even signed zero and sub-millimetre differences survive the remap.
export function compactDepthPositions(positions,indices){
 const count=positions.length/3;
 const words=new Uint32Array(positions.buffer,positions.byteOffset,positions.length);
 let size=1;
 while(size<count*2)size*=2;
 const slots=new Uint32Array(size),remap=new Uint32Array(count);
 let unique=0;
 for(let i=0;i<count;i++){
  const x=words[3*i],y=words[3*i+1],z=words[3*i+2];
  const hash=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791);
  let slot=(hash^(hash>>>16))&(size-1);
  while(slots[slot]){
   const j=3*(slots[slot]-1);
   if(words[j]===x&&words[j+1]===y&&words[j+2]===z)break;
   slot=(slot+1)&(size-1);
  }
  if(!slots[slot]){
   const j=3*unique;
   words[j]=x;words[j+1]=y;words[j+2]=z;
   slots[slot]=++unique;
  }
  remap[i]=slots[slot]-1;
 }
 if(unique===count)return positions;
 for(let i=0;i<indices.length;i++)indices[i]=remap[indices[i]];
 return positions.slice(0,unique*3);
}
