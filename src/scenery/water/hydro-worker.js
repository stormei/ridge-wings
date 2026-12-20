import {regionalShore} from './regional-shore.js';
import {prepareHydroTile} from './hydro-tile.js';
self.onmessage=async({data:{id,bytes,span,shore}})=>{
 try{
  if(shore){
   const result=regionalShore(shore);
   self.postMessage({id,shore:result},[result.data.buffer]);
   return;
  }
  const data=new Uint8Array(bytes);
  const input=data[0]===31&&data[1]===139
   ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
   :JSON.parse(new TextDecoder().decode(data));
  const tile=prepareHydroTile(input,id,span);
  const buffers=tile.meshes.flatMap(m=>[m.positions.buffer,m.indices.buffer]);
  self.postMessage({id,tile},[...buffers,tile.mask.values.buffer,tile.mask.offsets.buffer]);
 }catch(e){self.postMessage({id,error:String(e)});}
};
