// Hand one finished detail tile per frame to the shared RG coast atlas.
// Keep the existing loader available for browsers without worker canvas.
export function createCoastMaskReader(fallback){
 let worker,disposed=false,next=0,frame;
 const pending=new Map(),ready=[];
 function stop(){
  worker?.terminate();
  worker=null;
  for(const {resolve} of pending.values())resolve(null);
  pending.clear();
 }
 function publish(){
  frame=undefined;
  ready.shift()?.();
  if(ready.length)frame=requestAnimationFrame(publish);
 }
 if(typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function'){
  try{
   worker=new Worker(new URL('./coast-mask-worker.js',import.meta.url),{type:'module'});
   worker.onerror=worker.onmessageerror=stop;
   worker.onmessage=({data})=>{
    const job=pending.get(data.id);
    if(!job)return;
    pending.delete(data.id);
    if(data.error){job.reject(Error(data.error));return;}
    ready.push(()=>job.resolve(disposed?null:data));
    if(frame===undefined)frame=requestAnimationFrame(publish);
   };
  }catch{stop();}
 }
 async function read(url){
  if(disposed)return null;
  if(worker){
   const result=await new Promise((resolve,reject)=>{
    const id=++next;
    pending.set(id,{resolve,reject});
    try{worker.postMessage({id,url});}catch{stop();}
   });
   if(result||disposed)return result;
  }
  return fallback(url);
 }
 return {read,dispose(){
  disposed=true;
  stop();
  if(frame!==undefined)cancelAnimationFrame(frame);
  for(const release of ready.splice(0))release();
 }};
}
