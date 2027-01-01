import {shapeGround} from './ground-relief.js';
import {terrainBlockBounds,terrainBlockSize} from './terrain-block-bounds.js';
import {prepareTerrainChain} from './terrain-morph-kernel.js';
import {loadTerrainWasm,prepareWasmChain} from './terrain-wasm.js';

let moduleReady,failed=false,geometryM2;
self.onmessage=async({data:{id,input,wasm}})=>{
 try{
  if(input.geometryM2)geometryM2=input.geometryM2;
  const start=performance.now(),stats={wasmSurfaces:0},transfer=[];
  let result;
  if(wasm&&!failed&&input.surfaces.some(s=>s.axes)){
   try{
    moduleReady??=loadTerrainWasm();
    const kernel=await moduleReady;
    result=prepareWasmChain(kernel,input,stats);
    stats.memory=kernel.memory.buffer.byteLength;
   }catch(error){
    failed=true;
    stats.wasmSurfaces=0;
    stats.wasmFailure=true;
    console.warn('Terrain worker using JavaScript',error);
   }
  }
  result??=prepareTerrainChain(input);
  for(let i=0;i<result.length;i++){
   const grid=input.surfaces[i];
   const surface=result[i]=shapeGround(result[i],grid,grid.baseHeights,geometryM2);
   if(surface.adaptive){
    const {index,offsets,flags}=surface.adaptive;
    transfer.push(index.buffer,offsets.buffer,flags.buffer);
   }
   if(surface.forms)transfer.push(surface.forms.buffer);
   if(surface.edgeCodes)transfer.push(surface.edgeCodes.buffer);
   if(surface.contactHeights)transfer.push(surface.contactHeights.buffer);
   transfer.push(surface.positions.buffer,surface.normals.buffer);
   const {segments}=input.surfaces[i];
   if(segments<3*terrainBlockSize)continue;
   surface.blocks??=terrainBlockBounds(surface.positions,segments);
   transfer.push(surface.blocks.buffer);
  }
  stats.elapsed=performance.now()-start;
  self.postMessage({id,result,stats},transfer);
 }catch(error){self.postMessage({id,error:String(error.stack||error)});}
};
