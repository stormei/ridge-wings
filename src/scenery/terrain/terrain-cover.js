// A GPU-backed imagery mosaic can make getImageData synchronously wait tens
// of milliseconds. Snapshot asynchronously and do thumbnail readback off RAF.
import {featherImageryDetail} from './terrain-imagery-feather.js';
import {blitOverlap,createCoverPool} from './terrain-cover-shift.js';

function makeCanvas(width,height){
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 return canvas;
}

function closeImages(result){
 result.feather?.close?.();
 for(const patch of result.patches??[])patch.feather.close?.();
}

export function createTerrainCoverReader({
 stage,
 enabled=true,workerFactory=()=>new Worker(new URL('./terrain-cover-worker.js',import.meta.url),{type:'module'}),
 incremental=new URLSearchParams(globalThis.location?.search).get('terraincpu')!=='0'
}={}){
 let worker=null,failed=!enabled,disposed=false,id=0;
 const pending=new Map(),stats={photoReuses:0,workerJobs:0,mainThreadJobs:0,partialJobs:0,featherPixelsSkipped:0,
  repairTiles:0,pooledBytes:0,canvasesReused:0};
 const pool=createCoverPool(makeCanvas,stats);
 function stop(error){
  failed=true;worker?.terminate();worker=null;
  for(const job of pending.values())job.reject(error);
  pending.clear();
 }
 function complete({data}){
  const job=pending.get(data.id);
  if(!job){closeImages(data);return;}
  pending.delete(data.id);
  if(data.error)job.reject(Error(data.error));
  else job.resolve(data.feather||data.patches?data:data.pixels);
 }
 function fallback(source,options){
  stats.mainThreadJobs++;
  const context=makeCanvas(256,256).getContext('2d',{willReadFrequently:true});
  context.drawImage(source,0,0,256,256);
  const pixels=context.getImageData(0,0,256,256).data;
  return options?{pixels,feather:featherImageryDetail(source,options.fadeFraction,options.reduction)}:pixels;
 }
 async function read(source,options,mosaic){
  if(disposed)throw Error('Terrain cover reader disposed');
  if(!worker&&!failed){
   try{
    if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined')failed=true;
    else{
     worker=workerFactory();
     worker.onmessage=complete;
     worker.onerror=worker.onmessageerror=()=>stop(Error('Terrain cover worker unavailable'));
    }
   }catch{failed=true;}
  }
  if(!worker||failed)return fallback(source,options);
  let bitmap;
  try{
   bitmap=await createImageBitmap(source,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
   if(disposed)throw Error('Terrain cover reader disposed');
   const jobId=++id;
   stats.workerJobs++;
   return await new Promise((resolve,reject)=>{
    pending.set(jobId,{resolve,reject});
    worker.postMessage({id:jobId,bitmap,options,patches:mosaic?.patches},[bitmap]);
   });
  }catch(error){
   bitmap?.close();
   if(disposed)throw error;
   stop(error);
   return fallback(source,options);
  }
 }
 function compose(imagery,mosaic){
  try{
   if(!imagery.patches){
    const {feather}=imagery,canvas=makeCanvas(feather.width,feather.height);
    canvas.getContext('2d').drawImage(feather,0,0);
    return canvas;
   }
   const {display,keep,patches,repairs}=mosaic;
   const canvas=makeCanvas(display.width,display.height),context=canvas.getContext('2d');
   blitOverlap(context,display,keep);
   for(const {x,y,feather} of imagery.patches)context.drawImage(feather,x,y);
   stats.partialJobs++;
   stats.repairTiles+=repairs;
   stats.featherPixelsSkipped+=canvas.width*canvas.height-patches.reduce((sum,r)=>sum+r.width*r.height,0);
   // The display canvas remains authoritative if the optional GPU preview
   // misses, is superseded by another ring or the request is cancelled.
   if(!disposed)stage?.(canvas,mosaic,imagery.patches);
   return canvas;
  }finally{closeImages(imagery);}
 }
 return {stats,read,compose,
  shift:(lod,x,y)=>incremental&&!disposed?pool.shift(lod,x,y):null,
  release(canvas){if(disposed)canvas.width=canvas.height=0;else pool.release(canvas);},
  dispose(){disposed=true;stop(Error('Terrain cover reader disposed'));pool.dispose();}
 };
}
