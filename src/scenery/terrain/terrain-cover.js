// A GPU-backed imagery mosaic can make getImageData synchronously wait tens
// of milliseconds. Snapshot asynchronously and do thumbnail readback off RAF.
import {featherImageryDetail} from './terrain-imagery-feather.js';
export function createTerrainCoverReader({enabled=true,workerFactory=()=>new Worker(new URL('./terrain-cover-worker.js',import.meta.url),{type:'module'})}={}){
 let worker=null,failed=!enabled,disposed=false,id=0;const pending=new Map(),stats={workerJobs:0,mainThreadJobs:0};
 const fallback=(source,options)=>{stats.mainThreadJobs++;const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(source,0,0,256,256);const pixels=context.getImageData(0,0,256,256).data;return options?{pixels,feather:featherImageryDetail(source,options.fadeFraction,options.reduction)}:pixels;};
 return {stats,async read(source,options){
  if(disposed)throw Error('Terrain cover reader disposed');
  if(!worker&&!failed){try{
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined')failed=true;
   else{worker=workerFactory();worker.onmessage=({data})=>{const job=pending.get(data.id);if(!job){data.feather?.close();return;}pending.delete(data.id);data.error?job.reject(Error(data.error)):job.resolve(data.feather?{pixels:data.pixels,feather:data.feather}:data.pixels);};worker.onerror=()=>{failed=true;worker?.terminate();worker=null;for(const job of pending.values())job.reject(Error('Terrain cover worker unavailable'));pending.clear();};}
  }catch{failed=true;}}
  if(!worker||failed)return fallback(source,options);
  let bitmap;
  try{
   bitmap=await createImageBitmap(source,{colorSpaceConversion:'none',premultiplyAlpha:'none'});if(disposed)throw Error('Terrain cover reader disposed');
   const jobId=++id;stats.workerJobs++;return await new Promise((resolve,reject)=>{pending.set(jobId,{resolve,reject});worker.postMessage({id:jobId,bitmap,options},[bitmap]);});
  }catch(error){bitmap?.close();if(disposed)throw error;failed=true;worker?.terminate();worker=null;for(const job of pending.values())job.reject(error);pending.clear();return fallback(source,options);}
 },dispose(){disposed=true;worker?.terminate();worker=null;for(const job of pending.values())job.reject(Error('Terrain cover reader disposed'));pending.clear();}};
}
