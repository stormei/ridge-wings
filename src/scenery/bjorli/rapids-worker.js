import {regionalRapids} from '../water/regional-rapids.js';
import {rapidPanel} from './rapids.js';

self.onmessage=({data:{id,base,x,z,origin,regional,eye}})=>{
 try{
  const buffers=[];
  function pack(g){
   if(!g)return null;
   const data={index:g.index.array};
   buffers.push(data.index.buffer);
   for(const [key,a] of Object.entries(g.attributes)){
    data[key]={array:a.array,size:a.itemSize};
    buffers.push(a.array.buffer);
   }
   return data;
  }
  const {water,stones,partial}=regional?regionalRapids(base,id,origin,eye):rapidPanel(base,x,z,origin);
  self.postMessage({id,partial,water:pack(water),stones:pack(stones)},buffers);
 }catch(e){self.postMessage({id,error:String(e)});}
};
