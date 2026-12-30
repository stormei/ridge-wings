import {visibilityKernel,cameraBlocks} from './visibility-wasm.js';
import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {terrainBlockSize as BLOCK,terrainBlockBounds} from './terrain-block-bounds.js';

// Photographic terrain is a regular grid with zero, one or two triangles
// per cell (shoreline mask). Offsets let us copy contiguous spans of each
// original row without changing any triangle or its order.
function grid(index,n){
 const width=Math.ceil(n/BLOCK),stride=width+1,offsets=new Uint32Array(n*stride);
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
 const source=index.array,{width,stride,offsets}=grid(source,n);
 // Where the water mirror and outdoor cube alternate, sharing their range
 // forces a full repack and upload on each switch, even with a fixed view.
 const slotCount=separateReflections?3:2;
 const packed=new source.constructor(source.length*slotCount);
 const slots=Array.from({length:slotCount},(_,i)=>({
  start:i*source.length,count:0,visible:new Int8Array(width*width).fill(-1)
 }));
 const matrix=Matrix.Identity(),clip=Matrix.Identity(),world=Matrix.Identity();
 const frustum=Frustum.GetPlanes(matrix);
 let version=-1,boxes,position,data;
 mesh.userData.compactTerrain=true;

 mesh.onBeforeRender=(_renderer,_scene,camera,_geometry,material)=>{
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
   for(let y=first*BLOCK;y<n;y++){
    if(y%BLOCK===0&&y/BLOCK>last&&bands[y/BLOCK]===cursor)break;
    if(y%BLOCK===0)bands[y/BLOCK]=cursor;
    const base=Math.floor(y/BLOCK)*width,row=y*stride;
    let x=0;
    while(x<width){
     if(!visible[base+x]){x++;continue;}
     const begin=offsets[row+x];
     while(x<width&&visible[base+x])x++;
     const end=offsets[row+x];
     packed.set(source.subarray(begin,end),cursor);cursor+=end-begin;
    }
    if(y===n-1)bands[width]=cursor;
   }
   slot.count=bands[width]-start;
   if(cursor>beginBand){index.addUpdateRange(beginBand,cursor-beginBand);index.needsUpdate=true;}
  }
  // One fixed-size GPU buffer for all views. Restore the CPU array after
  // every draw so morphing, normal calculation and picking use the full grid.
  index.array=packed;index.count=packed.length;
  g.setDrawRange(start,slot.count);
  if(main&&planes){
   // Preserve the main slot offsets across onAfterRender, which restores
   // the complete CPU grid. Mirror and cube updates never touch this slot.
   if(last>=0||slot.primary?.boxes!==boxes){
    slot.primary={boxes,visible,bands:slot.bands,width,count:slot.count};
   }
   return slot.primary;
  }
  if(!planes){
   slot.cube={boxes,data,visible,bands:slot.bands,width,x:clipMin?.x,y:clipMin?.y,right:clipMax?.x,top:clipMax?.y};
   return slot.cube;
  }
 };
 mesh.onAfterRender=()=>{
  index.array=source;index.count=source.length;
  g.setDrawRange(0,Infinity);
 };
}
