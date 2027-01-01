import {visibilityKernel,cameraBlocks} from './visibility-wasm.js';
import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {terrainBlockSize as BLOCK,terrainBlockBounds} from './terrain-block-bounds.js';

// Photographic terrain is a regular grid with zero, one or two triangles
// per cell (shoreline mask). Offsets let us copy contiguous spans of each
// original row without changing any triangle or its order.
function grid(index,n,regular){
 const width=Math.ceil(n/BLOCK),stride=width+1,offsets=new Uint32Array(n*stride);
 // The grid worker emits both triangles in every cell. Require the full
 // index count as well as the worker's layout flag before skipping the scan.
 if(regular&&index.length===n*n*6){
  for(let y=0;y<n;y++)for(let x=0;x<=width;x++){
   offsets[y*stride+x]=6*(y*n+Math.min(n,x*BLOCK));
  }
  return {width,stride,offsets};
 }
 let at=0;
 for(let y=0;y<n;y++){
  for(let x=0;x<width;x++){
   offsets[y*stride+x]=at;
   // First indices of the two cell triangles are a and b. The second
   // triangle at the end of a block consequently starts on its boundary.
   const end=y*(n+1)+Math.min(n,(x+1)*BLOCK);
   while(at<index.length){
    const a=index[at];
    if(a>end||a===end&&index[at+1]===a+n+1)break;
    at+=3;
   }
  }
  offsets[y*stride+width]=at;
 }
 return {width,stride,offsets};
}
export function enableTerrainVisibility(mesh,n,mainCamera,separateReflections=false){
 const g=mesh.geometry,index=g.index;
 if(n<BLOCK*3||!index?.count||g.attributes.position.count!==(n+1)**2)return;
 if(typeof window!=='undefined')void visibilityKernel.load();
 const canonical=index.array,layout=grid(canonical,n,g.userData.regularTerrainGrid);
 const {width,stride}=layout;
 let source=canonical,offsets=layout.offsets,topology;
 // Each horizontal run covers the same block columns on all 32 rows.
 // Keep a single scratch array for all cameras and redraws of this grid.
 const runs=new Uint32Array(stride);
 // Where the water mirror and outdoor cube alternate, sharing their range
 // forces a full repack and upload on each switch, even with a fixed view.
 const slotCount=separateReflections?3:2;
 const packed=new canonical.constructor(canonical.length*slotCount);
 const slots=Array.from({length:slotCount},(_,i)=>({
  start:i*canonical.length,count:0,visible:new Int8Array(width*width).fill(-1)
 }));
 const matrix=Matrix.Identity(),clip=Matrix.Identity(),world=Matrix.Identity();
 const frustum=Frustum.GetPlanes(matrix);
 let version=-1,boxes,position,data;
 mesh.userData.compactTerrain=true;

 mesh.onBeforeRender=(_renderer,_scene,camera,_geometry,material)=>{
  // A retained grid can publish a new topology even when all its
  // visibility bits are unchanged. Invalidate every camera together.
  const adaptive=g.userData.adaptive;
  if(topology!==adaptive){
   topology=adaptive;
   source=adaptive?.index??canonical;
   offsets=adaptive?.offsets??layout.offsets;
   for(const cached of slots){
    cached.visible.fill(-1);
    cached.primary=cached.cube=null;
   }
  }
  const p=g.attributes.position;
  if(position!==p||version!==p.version){
   const prepared=g.userData.terrainBlocks;
   data=prepared?.array===p.array&&prepared.version===p.version&&prepared.segments===n
    ?prepared.data:terrainBlockBounds(p,n);
   // A new array identity also invalidates cached cube face ranges.
   boxes=Array.from({length:width*width},(_,i)=>{
    return {min:Vector3.FromArray(data,6*i),max:Vector3.FromArray(data,6*i+3)};
   });
   position=p;version=p.version;
  }
  // Each camera has its own projection (including oblique water clipping).
  // Use only the four lateral planes. Near/far can use logarithmic depth.
  const planes=camera.isCubeCamera?0:4;
  if(planes){
   if(camera.view?.m)camera.view.multiplyToRef(camera.projection,clip);
   else{
    Matrix.FromArrayToRef(camera.matrixWorldInverse.elements,0,matrix);
    Matrix.FromArrayToRef(camera.projectionMatrix.elements,0,world);
    matrix.multiplyToRef(world,clip);
   }
   if(mesh.world)world.copyFrom(mesh.world);
   else Matrix.FromArrayToRef(mesh.matrixWorld.elements,0,world);
   world.multiplyToRef(clip,matrix);
   Frustum.GetPlanesToRef(matrix,frustum,false);
  }
  const main=(camera.source??camera)===mainCamera;
  const slot=slots[main?0:planes?1:slotCount-1],{visible,start}=slot;
  const {clipMin,clipMax}=material.userData;
  // Cube faces share the all-direction selection. A secondary water
  // camera can reuse this slot, so invalidate it on every non-cube draw.
  const cube=slot.cube;
  if(!planes&&cube?.boxes===boxes&&cube.x===clipMin?.x&&cube.y===clipMin?.y&&
     cube.right===clipMax?.x&&cube.top===clipMax?.y){
   index.array=packed;index.count=packed.length;
   g.setDrawRange(start,slot.count);
   return cube;
  }
  slot.cube=null;
  const native=cameraBlocks(data,frustum,planes,clipMin,clipMax);
  // The aircraft and probe still see their original ranges. The planar
  // mirror can also reject fully submerged blocks of translated terrain.
  const floor=camera.mirrorMinY==null?-Infinity:camera.mirrorMinY-world.m[13];
  let first=width,last=-1;
  for(let i=0;i<boxes.length;i++){
   const {min,max}=boxes[i];
   // Only omit complete blocks inside the fragment shader's existing hole.
   let draw=native?native[i]:clipMin&&min.x>clipMin.x&&max.x<clipMax.x&&min.z>clipMin.y&&max.z<clipMax.y?0:1;
   if(max.y<floor)draw=0;
   for(let k=0;!native&&draw&&k<planes;k++){
    const plane=frustum[k+2],v=plane.normal;
    if(plane.d+v.x*(v.x>0?max.x:min.x)+v.y*(v.y>0?max.y:min.y)+v.z*(v.z>0?max.z:min.z)<0)draw=0;
   }
   if(visible[i]!==draw){
    visible[i]=draw;
    const band=Math.floor(i/width);
    first=Math.min(first,band);last=band;
   }
  }
  // Keep the packed row-band boundaries for the all-direction probe.
  // A later face selection can trim this draw without repacking the grid.
  if(last>=0){
   const bands=slot.bands??=new Uint32Array(width+1);
   // A turn usually changes only a few bands. The prefix is already
   // packed. Stop when the unchanged suffix still has the same offset.
   const beginBand=first===0?start:bands[first];
   let cursor=beginBand;
   for(let band=first;band<width;band++){
    if(band>last&&bands[band]===cursor)break;
    bands[band]=cursor;
    const base=band*width,bottom=Math.min(n,(band+1)*BLOCK);
    let x=0,length=0;
    while(x<width){
     if(!visible[base+x]){x++;continue;}
     runs[length++]=x;
     while(x<width&&visible[base+x])x++;
     runs[length++]=x;
    }
    if(length===2&&runs[0]===0&&runs[1]===width){
     // Even a masked shoreline band is contiguous in the source stream.
     const begin=offsets[band*BLOCK*stride],end=offsets[bottom*stride-1];
     packed.set(source.subarray(begin,end),cursor);cursor+=end-begin;
    }else if(length){
     for(let y=band*BLOCK;y<bottom;y++){
      const row=y*stride;
      for(let k=0;k<length;k+=2){
       const begin=offsets[row+runs[k]],end=offsets[row+runs[k+1]];
       packed.set(source.subarray(begin,end),cursor);cursor+=end-begin;
      }
     }
    }
    if(bottom===n)bands[width]=cursor;
   }
   slot.count=bands[width]-start;
   if(cursor>beginBand){index.addUpdateRange(beginBand,cursor-beginBand);index.needsUpdate=true;}
  }
  // One fixed-size GPU buffer for all views. Restore the CPU array after
  // every draw so morphing and normal calculation retain the full grid.
  index.array=packed;index.count=packed.length;
  g.setDrawRange(start,slot.count);
  if(main&&planes){
   // Preserve the main slot offsets across onAfterRender, which restores
   // the complete CPU grid. Mirror and cube updates never touch this slot.
   if(last>=0||slot.primary?.boxes!==boxes){
    slot.primary={boxes,visible,bands:slot.bands,width,count:slot.count};
   }
   const stats=g.userData.geometryM2?.adaptive;
   if(stats&&adaptive&&slot.count){
    stats.mainFrames=(stats.mainFrames??0)+1;
    stats.mainTriangles=slot.count/3;
   }
   return slot.primary;
  }
  if(!planes){
   slot.cube={boxes,data,visible,bands:slot.bands,width,x:clipMin?.x,y:clipMin?.y,right:clipMax?.x,top:clipMax?.y};
   return slot.cube;
  }
 };
 mesh.onAfterRender=()=>{
  index.array=canonical;index.count=canonical.length;
  g.setDrawRange(0,Infinity);
 };
}
