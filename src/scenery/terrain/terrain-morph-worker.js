import {BufferAttribute} from 'three';
import {terrainBlockBounds,terrainBlockSize} from './terrain-block-bounds.js';
import {prepareTerrainChain} from './terrain-morph-kernel.js';
self.onmessage=({data:{id,input}})=>{
 try{
  const result=prepareTerrainChain(input),transfer=[];
  for(const [i,surface] of result.entries()){
   transfer.push(surface.positions.buffer,surface.normals.buffer);
   const {segments}=input.surfaces[i];
   if(segments<3*terrainBlockSize)continue;
   surface.blocks=terrainBlockBounds(new BufferAttribute(surface.positions,3),segments);
   transfer.push(surface.blocks.buffer);
  }
  self.postMessage({id,result},transfer);
 }catch(error){self.postMessage({id,error:String(error.stack||error)});}
};
