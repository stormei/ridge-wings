// CacheStorage, response streams and bitmap decoding can each require several
// turns of the event loop. Keep those turns independent of WebGPU submissions.
// The stream still owns concurrency, priority, deduplication and decoded images.
export function createTerrainTileLoader(fallback,makeWorker=()=>new Worker(
 new URL('./terrain-tile-worker.js',import.meta.url),{type:'module'})){
 const jobs=new Map();
 let worker,next=0,stopped=false,disposed=false;
 const stats={decoded:0,fallback:0};
 function finish(id){
  const job=jobs.get(id);
  if(job){
   jobs.delete(id);
   job.signal.removeEventListener('abort',job.abort);
  }
  return job;
 }
 async function retry(job){
  stats.fallback++;
  try{job.resolve(await fallback(job.url,job.signal,job.speculative));}
  catch(error){job.reject(error);}
 }
 function stop(dispose=false){
  stopped=true;
  disposed||=dispose;
  worker?.terminate();
  worker=null;
  for(const id of jobs.keys()){
   const job=finish(id);
   if(dispose)job.reject(new DOMException('Terrain loader disposed','AbortError'));
   else retry(job);
  }
 }
 function receive({data:{id,image,error,status,ortho}}){
  const job=finish(id);
  if(!job){image?.close();return;}
  if(ortho&&job.ortho)Object.assign(job.ortho,ortho);
  if(image){stats.decoded++;job.resolve(image);}
  else if(error)job.reject(Object.assign(new Error(error),{status}));
  else retry(job); // Browser needs the HTMLImageElement decoder.
 }
 function load(url,signal,speculative,ortho){
  if(signal.aborted)return Promise.reject(signal.reason);
  if(disposed)return Promise.reject(new DOMException('Terrain loader disposed','AbortError'));
  if(stopped){stats.fallback++;return fallback(url,signal,speculative);}
  return new Promise((resolve,reject)=>{
   const id=++next;
   const abort=()=>{
    finish(id);
    reject(signal.reason);
    worker?.postMessage({id,cancel:true});
   };
   jobs.set(id,{url,signal,speculative,ortho,resolve,reject,abort});
   signal.addEventListener('abort',abort,{once:true});
   try{
    if(!worker){
     worker=makeWorker();
     worker.onmessage=receive;
     worker.onerror=event=>{event.preventDefault?.();stop();};
     worker.onmessageerror=()=>stop();
    }
    worker.postMessage({id,url,speculative,ortho:!!ortho});
   }catch{stop();}
  });
 }
 load.withOrtho=load;
 return {load,stats,dispose:()=>stop(true)};
}
