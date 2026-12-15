import {prepareTerrainChain} from './terrain-morph-kernel.js';
self.onmessage=({data:{id,input}})=>{
 try{const result=prepareTerrainChain(input);self.postMessage({id,result},result.flatMap(surface=>[surface.positions.buffer,surface.normals.buffer]));}
 catch(error){self.postMessage({id,error:String(error.stack||error)});}
};
