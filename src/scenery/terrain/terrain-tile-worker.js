import {decodeTile} from './terrain-tile-decode.js';

import {createM8Ortho} from './m8-ortho.js';

const active=new Map();
let overlay;
self.onmessage=async({data:{id,url,speculative,cancel,ortho}})=>{
 if(cancel){active.get(id)?.abort();return;}
 const controller=new AbortController();
 active.set(id,controller);
 try{
  if(ortho)overlay??=createM8Ortho(decodeTile);
  const load=ortho?overlay.load:decodeTile;
  const image=await load(url,controller.signal,speculative);
  if(!image){self.postMessage({id});return;}
  if(controller.signal.aborted){image.close();return;}
  try{self.postMessage({id,image,ortho:ortho?overlay.stats:undefined},[image]);}
  catch{image.close();self.postMessage({id});}
 }catch(error){
  if(!controller.signal.aborted)self.postMessage({id,status:error.status,error:error.message});
 }finally{active.delete(id);}
};
