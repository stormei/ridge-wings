import {decodeTile} from './terrain-tile-decode.js';

const active=new Map();
self.onmessage=async({data:{id,url,speculative,cancel}})=>{
 if(cancel){active.get(id)?.abort();return;}
 const controller=new AbortController();
 active.set(id,controller);
 try{
  const image=await decodeTile(url,controller.signal,speculative);
  if(!image){self.postMessage({id});return;}
  if(controller.signal.aborted){image.close();return;}
  try{self.postMessage({id,image},[image]);}
  catch{image.close();self.postMessage({id});}
 }catch(error){
  if(!controller.signal.aborted)self.postMessage({id,status:error.status,error:error.message});
 }finally{active.delete(id);}
};
