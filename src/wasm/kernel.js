// Each browser realm owns its module and scratch space. Synchronous callers
// can continue with their reference implementation during compilation.
export function createKernel(url,imports={}){
 let ready,exports=null,failed=false,calls=0;
 function disable(error){
  if(!failed)console.warn('Using JavaScript for '+url.pathname,error);
  failed=true;exports=null;
 }
 function load(bytes){
  if(failed)return Promise.resolve(null);
  return ready??=(async()=>{
   try{
    if(!bytes){
     // A stalled download must not block the grid or hydro worker indefinitely.
     const response=await fetch(url,{signal:AbortSignal.timeout(3000)});
     if(!response.ok)throw Error('HTTP '+response.status);
     bytes=await response.arrayBuffer();
    }
    const {instance}=await WebAssembly.instantiate(bytes,imports);
    return exports=instance.exports;
   }catch(error){disable(error);return null;}
  })();
 }
 return {load,disable,get current(){return exports;},
  run(fn){
   if(exports)try{const value=fn(exports);calls++;return value;}catch(error){disable(error);}
   return null;
  },
  get stats(){return {calls,failed,bytes:exports?.memory.buffer.byteLength??0};}
 };
}
