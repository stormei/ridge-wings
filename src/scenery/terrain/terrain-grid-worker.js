import {parallelSampler} from './grid-parallel.js';
import {localSampler} from './grid-wasm.js';
import {createTerrainGridBuilder} from './terrain-grid-kernel.js';

let build;
self.onmessage=async({data:{id,input,setup}})=>{
 try{
  if(setup)build=parallelSampler(setup).then(parallel=>parallel??localSampler(setup)).then(sampler=>createTerrainGridBuilder({...setup,sampler}));
  const result=await (await build)(input);
  const {positions,baseHeights,biomes,elevationNormals,layout}=result;
  const buffers=[positions.buffer,baseHeights.buffer,biomes.buffer];
  if(elevationNormals)buffers.push(elevationNormals.data.buffer);
  if(layout)buffers.push(layout.indices.buffer,layout.uvs.buffer,layout.colors.buffer);
  self.postMessage({id,result},buffers);
 }catch(error){
  self.postMessage({id,error:String(error.stack||error)});
 }
};
