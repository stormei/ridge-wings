import {shapeGround} from './ground-relief.js';
import {publishSurface} from './terrain-surface.js';
import {gridAxes} from './terrain-grid-surface.js';
import * as MathUtils from './terrain-math.js';
import {sampleLodSurfaceHeight} from './terrain-clipmap.js';
import {prepareTerrainChain} from './terrain-morph-kernel.js';

// A finer ring depends on its own DEM and the completed coarser surface. A
// changed fine ring cannot affect any coarser ring. Cache those dependencies
// instead of rebuilding normals/bounds for the entire world on every tile move.
export function createTerrainMorpher({wasm=true,geometryM2=null,workerFactory=()=>typeof Worker==='undefined'?null:new Worker(new URL('./terrain-morph-worker.js',import.meta.url),{type:'module'})}={}){
 let sentField=false;
 const completed=new WeakMap(),pending=new Map();let revision=0,worker=null,workerFailed=false,nextId=0,disposed=false;
 const stats={workerJobs:0,wasmSurfaces:0,wasmFailures:0,wasmBytes:0,workerMs:0,mainThreadJobs:0,staleRetries:0,savedIndexBytes:0,savedPositionBytes:0};
 // One failed message can strand other rings sharing the same worker.
 // Release every wait so each prepare call retries with its own fresh input.
 function stopWorker(error){
  workerFailed=true;worker?.terminate();worker=null;
  for(const job of pending.values())job.reject(error);
  pending.clear();
 }
 function execute(input){
  if(!worker&&!workerFailed){try{worker=workerFactory();if(!worker)workerFailed=true;else{
   worker.onmessage=({data})=>{const job=pending.get(data.id);if(!job)return;pending.delete(data.id);
    if(data.stats){
     stats.wasmSurfaces+=data.stats.wasmSurfaces;
     stats.wasmFailures+=Number(!!data.stats.wasmFailure);
     stats.wasmBytes=data.stats.memory??stats.wasmBytes;
     stats.workerMs+=data.stats.elapsed;
    }
    data.error?job.reject(Error(data.error)):job.resolve(data.result);};
   worker.onerror=worker.onmessageerror=()=>stopWorker(Error('Terrain worker unavailable'));
  }}catch{workerFailed=true;}}
  if(!worker){stats.mainThreadJobs++;return Promise.resolve(prepareTerrainChain(input).map((s,i)=>shapeGround(s,input.surfaces[i],input.surfaces[i].baseHeights,geometryM2?.field)));}
  // Clone the immutable pages once per flight. Keep the main-thread copy
  // intact for synchronous rebuilds and recovery after a worker failure.
  if(!sentField&&geometryM2?.field&&input.surfaces.some(s=>s.relief?.geometryM2)){
   input.geometryM2=geometryM2.field;
   sentField=true;
   stats.fieldBytes=input.geometryM2.byteLength;
  }
  const id=++nextId;stats.workerJobs++;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});worker.postMessage({id,input,wasm},[...input.surfaces.flatMap(s=>[(s.axes??s.positions).buffer,...(s.index?[s.index.buffer]:[]),s.baseHeights.buffer]),...(input.coarse?[input.coarse.positions.buffer]:[])]);});
 }
 function copyLayout({mesh:{geometry},segments}){
  const positions=geometry.attributes.position.array;
  if(!geometry.userData.regularTerrainGrid)return {positions:positions.slice(),index:geometry.index.array.slice()};
  const axes=gridAxes(positions,segments);
  stats.savedIndexBytes+=geometry.index.array.byteLength;
  stats.savedPositionBytes+=positions.byteLength-axes.byteLength;
  return {axes};
 }
 function parentOf(lod,lods){return lods.slice(lods.findIndex(l=>l===lod||l.name===lod.name)+1).find(l=>l.mesh?.visible&&l.bounds&&l.baseHeights);}
 function stamp(coarse){const geometry=coarse?.mesh.geometry;return {geometry,revision:geometry?completed.get(geometry)?.revision:0};}
 function update(lods){
  const active=lods.filter(lod=>lod.mesh?.visible&&lod.bounds&&lod.baseHeights);let changed=0;
  for(let level=active.length-1;level>=0;level--){
   const fine=active[level],coarse=active[level+1],geometry=fine.mesh.geometry;
   const coarseGeometry=coarse?.mesh.geometry,coarseRevision=coarseGeometry?completed.get(coarseGeometry)?.revision:0;
   const old=completed.get(geometry);
   if(old&&old.base===fine.baseHeights&&old.key===fine.key&&old.coarse===coarseGeometry&&old.coarseRevision===coarseRevision)continue;
   const position=geometry.attributes.position;
   for(let i=0;i<fine.baseHeights.length;i++)position.setY(i,fine.baseHeights[i]);
   if(coarse){
    const b=fine.bounds,span=Math.min(b.maxX-b.minX,b.maxZ-b.minZ),band=Math.min(900,Math.max(80,span*.055));
    for(let i=0;i<position.count;i++){
     const x=position.getX(i),z=position.getZ(i),edge=Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);if(edge>=band)continue;
     const height=sampleLodSurfaceHeight(coarse,x,z);if(height===null)continue;
     const q=MathUtils.clamp(edge/band,0,1),smooth=q*q*(3-2*q);
     position.setY(i,MathUtils.lerp(fine.baseHeights[i],height,1-smooth));
    }
   }
   position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere?.();
   if(geometry.userData?.relief){
    const surface=shapeGround({positions:position.array,normals:geometry.attributes.normal.array},
     {relief:geometry.userData.relief,segments:fine.segments,bounds:fine.bounds,index:geometry.index.array},undefined,geometryM2?.field);
    if(surface.contactHeights){
     geometry.userData.geometryM2=surface.geometryM2;
     geometry.userData.adaptive=surface.adaptive;
     if(geometryM2&&surface.geometryM2)geometryM2.last={...surface.geometryM2,segments:fine.segments};
     geometry.userData.contactHeights=surface.contactHeights;
     publishMargins(geometry,surface);
     publishSurface(geometry,surface);
    }
   }
   completed.set(geometry,{base:fine.baseHeights,key:fine.key,coarse:coarseGeometry,coarseRevision,revision:++revision});changed++;
  }
  return changed;
 }
 update.prepare=async(lod,lods,resident=null,beforePublish,obsolete)=>{
  let failures=0;
  while(!disposed){
   if(obsolete?.())return false;
   const coarse=parentOf(lod,lods),before=stamp(coarse);
   const index=lods.findIndex(l=>l===lod||l.name===lod.name);
   const dependants=lod.mesh.visible?lods.slice(0,index).filter(l=>l.mesh?.visible&&l.bounds&&l.baseHeights).reverse():[];
   const targets=[lod,...dependants],versions=dependants.map(l=>({lod:l,mesh:l.mesh,...stamp(l)}));
   const input={surfaces:targets.map(l=>({...copyLayout(l),relief:l.mesh.geometry.userData.relief,baseHeights:l.baseHeights.slice(),bounds:l.bounds,segments:l.segments,
    focusTreeline:l.name==='focus'?(Number.isFinite(l.focusTreeline)?l.focusTreeline:Infinity):undefined})),
    coarse:coarse?{positions:coarse.mesh.geometry.attributes.position.array.slice(),segments:coarse.segments,bounds:coarse.bounds}:null};
   let result;try{result=await execute(input);}catch(error){
    // Keep the old visible tile if a worker fails. Retrying uses fresh arrays
    // because the failed worker may already own the transferred buffers.
    if(disposed||++failures>1)throw error;stopWorker(error);continue;
   }
   // Keep the old surface intact while a distant refresh waits for a
   // frame. Validate parents and dependants after any scheduling delay.
   if(obsolete?.())return false;
   const delay=!disposed&&beforePublish?.();
   if(delay)await delay;
   if(disposed)throw Error('Terrain preparation disposed');
   if(obsolete?.())return false;
   const current=stamp(parentOf(lod,lods)),currentDependants=lod.mesh.visible?lods.slice(0,index).filter(l=>l.mesh?.visible&&l.bounds&&l.baseHeights).reverse():[];
   if(current.geometry!==before.geometry||current.revision!==before.revision||currentDependants.length!==versions.length||versions.some((v,i)=>currentDependants[i]!==v.lod||v.lod.mesh!==v.mesh||stamp(v.lod).revision!==v.revision)){stats.staleRetries++;continue;}
   let parent=before;
   targets.forEach((target,i)=>{
    // A full opaque Bjorli grid has an invariant UV, colour and index layout.
    // Only replace its live arrays once every stitched surface is ready.
    if(i===0&&resident){
     const next=target.mesh.geometry.attributes.biome;
     resident.attributes.biome.array=next.array;
     resident.attributes.biome.needsUpdate=true;
    }
    const g=i===0&&resident?resident:target.mesh.geometry,surface=result[i];
    g.userData.relief=target.mesh.geometry.userData.relief;
    g.userData.contactHeights=surface.contactHeights;
    g.userData.geometryM2=surface.geometryM2;
    g.userData.adaptive=surface.adaptive;
    if(geometryM2&&surface.geometryM2)geometryM2.last={...surface.geometryM2,segments:target.segments};
    publishMargins(g,surface);
    publishSurface(g,surface);
    if(surface.blocks)g.userData.terrainBlocks={array:surface.positions,version:g.attributes.position.version,
     segments:target.segments,data:surface.blocks};
    else delete g.userData.terrainBlocks;
    // The optional photographic inset never parents a ring or moves the
    // ground used by scenery. Even discarded requests finish preparation.
    if(target.name==='focus')return;
    completed.set(g,{base:target.baseHeights,key:target.key,coarse:parent.geometry,coarseRevision:parent.revision,revision:++revision});parent={geometry:g,revision};
   });
   return;
  }
  throw Error('Terrain preparation disposed');
 };
 update.dispose=()=>{disposed=true;geometryM2?.dispose();stopWorker(Error('Terrain preparation disposed'));};
 update.stats=stats;
 Object.defineProperty(update,'revision',{get:()=>revision});
 return update;
}

// Integer biome in the low three bits. Two unorm8 masks, a 5-bit form and the class
// fit exactly in the existing Float32 stream, including on retained grids.
function publishMargins(geometry,{edgeCodes,forms}){
 const biome=geometry.attributes.biome;
 if(!biome||(!edgeCodes&&!forms))return;
 // Restitching after a coarser ring updates normally leaves the two
 // masks unchanged. Avoid invalidating the entire native vertex buffer.
 let changed=false;
 for(let i=0;i<biome.array.length;i++){
  const value=(biome.array[i]&7)+8*(edgeCodes?.[i]??0)+524288*(forms?.[i]??0);
  if(value!==biome.array[i]){biome.array[i]=value;changed=true;}
 }
 if(changed)biome.needsUpdate=true;
}
