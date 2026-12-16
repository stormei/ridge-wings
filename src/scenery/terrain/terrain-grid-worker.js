import {createTerrainGridBuilder} from './terrain-grid-kernel.js';

let build;
self.onmessage=async({data:{id,input,setup}})=>{
 try{
  if(setup)build=createTerrainGridBuilder(setup);
  const result=await build(input);
  const {positions,baseHeights,biomes,elevationNormals,layout}=result;
  const buffers=[positions.buffer,baseHeights.buffer,biomes.buffer];
  if(elevationNormals)buffers.push(elevationNormals.data.buffer);
  if(layout)buffers.push(layout.indices.buffer,layout.uvs.buffer,layout.colors.buffer);
  self.postMessage({id,result},buffers);
 }catch(error){
  self.postMessage({id,error:String(error.stack||error)});
 }
};
