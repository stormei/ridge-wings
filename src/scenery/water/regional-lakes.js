import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {lakeGeometry,waterMesh} from '../../rendering/babylon/water-geometry.js';
import {createWaterBoundaryIndex} from './water-boundary-index.js';

// A coarse spatial index selects exact vector tests; detail is never simplified.
export function indexRegionalLakes(lakes){
 const cells=new Map(),size=2000;
 const entries=lakes.map(lake=>{
  const points=lake.polygons.flatMap(p=>p.outer),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
  const entry={...lake,bounds,contains:createWaterBoundaryIndex(lake.polygons)};
  for(let x=Math.floor(bounds.minX/size);x<=Math.floor(bounds.maxX/size);x++)for(let z=Math.floor(bounds.minZ/size);z<=Math.floor(bounds.maxZ/size);z++){
   const key=`${x}:${z}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(entry);
  }
  return entry;
 });
 return {entries,at(x,z){return (cells.get(`${Math.floor(x/size)}:${Math.floor(z/size)}`)||[]).find(e=>e.contains(x,z))||null;}};
}

// The optional catalog uses its own opaque PBR surface. A single planar
// reflection from the main lake would be wrong at other elevations.
export function createRegionalLakes({scene,index,originElevation,processing,renderBatches}){
 const material=new PBRMaterial('Bjorli regional lakes',scene);
 if(processing)material.imageProcessingConfiguration=processing;
 Color3.FromHexString('#17292e').toLinearSpaceToRef(material.albedoColor,true);
 material.roughness=.22;
 material.metallic=0;
 material.enableSpecularAntiAliasing=true;
 const entries=index.entries.map(lake=>({lake,mesh:null}));
 let disposed=false,nextVisibility=0;
 const batched=[];
 for(const batch of renderBatches||[]){
  const positions=new Float32Array(batch.positions);
  const Index=positions.length/3>65535?Uint32Array:Uint16Array;
  const geometry={positions,indices:new Index(batch.indices)};
  const mesh=waterMesh(scene,material.name,geometry,material,1);
  mesh.position.y=.04-originElevation;
  batched.push(mesh);
 }
 return {update(viewer,seconds){
  if(disposed)return;
  if(renderBatches){
   if(seconds>=nextVisibility){
    nextVisibility=seconds+.25;
    for(const mesh of batched){
     const s=mesh.getBoundingInfo().boundingSphere;
     mesh.isVisible=Math.hypot(viewer.x-s.center.x,viewer.z-s.center.z)<35000+s.radius;
    }
   }
   return;
  }
  let built=false;
  for(const entry of entries){
   const {lake}=entry,b=lake.bounds;
   const dx=Math.max(b.minX-viewer.x,0,viewer.x-b.maxX),dz=Math.max(b.minZ-viewer.z,0,viewer.z-b.maxZ);
   const near=Math.hypot(dx,dz)<35000;
   if(!entry.mesh&&near&&!built){
    entry.mesh=waterMesh(scene,lake.name,lakeGeometry(lake.polygons),material,2);
    entry.mesh.rotation.x=-Math.PI/2;
    entry.mesh.position.y=lake.elevation-originElevation+.04;
    built=true;
   }
   if(entry.mesh)entry.mesh.isVisible=near;
  }
 },dispose(){
  if(disposed)return;
  disposed=true;
  for(const e of entries)e.mesh?.dispose();
  for(const mesh of batched)mesh.dispose();
  material.dispose();
 }};
}
