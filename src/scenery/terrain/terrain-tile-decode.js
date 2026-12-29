// Share the original tile cache, imagery fallback and request policy between
// the flight and the Bjorli bitmap worker. Predictions never write the cache.
import {createTileCache} from './terrain-tile-cache.js';
const streamCache=createTileCache();
const tileCachePromise=Promise.resolve().then(()=>globalThis.caches?.open('flightline-map-tiles-v1')).catch(()=>null);
let nextIgnRequest=0;

async function fetchSceneryImage(url,signal){
 const ign=(url.startsWith('/api/ign-imagery/')||url.startsWith('/api/wasserkuppe-imagery/'));
 for(let attempt=0;attempt<4;attempt++){
  if(ign){const now=performance.now(),slot=Math.max(now,nextIgnRequest);nextIgnRequest=slot+80;if(slot>now)await new Promise(resolve=>setTimeout(resolve,slot-now));}
  const response=await fetch(url,{mode:'cors',credentials:'omit',signal});
  if(response.headers.get('blank-tile')==='true'&&url.endsWith('?blankTile=false')){
   throw Object.assign(new Error(`Tile unavailable: ${url}`),{status:404});
  }
  if(response.ok)return response;
  if(!ign||![429,500,502,503,504].includes(response.status)||attempt===3)throw Object.assign(new Error(`Tile request failed: ${response.status} ${url}`),{status:response.status});
  await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));
 }
}
function decodeImage(src,revoke=false){return new Promise((resolve,reject)=>{let img=new Image();img.crossOrigin='anonymous';img.onload=()=>{if(revoke)URL.revokeObjectURL(src);resolve(img)};img.onerror=error=>{if(revoke)URL.revokeObjectURL(src);reject(error)};img.src=src})}
async function decodeBlob(blob,timeout){
 let image;
 if(typeof createImageBitmap==='function'){try{image=await createImageBitmap(blob);}catch{}}
 if(!image&&typeof Image!=='undefined')image=await decodeImage(URL.createObjectURL(blob),true);
 if(timeout?.aborted){image?.close();throw timeout.reason;}
 return image??null;
}

export async function decodeTile(url,signal,speculative=false,availability=null,{streamedCache=!!signal}={}){
 // Cancellation applies to every provider. Only the worker-backed cache
 // uses a short deadline and requires fetch rather than an image fallback.
 const timeout=signal&&streamedCache?AbortSignal.any([signal,AbortSignal.timeout(12000)]):signal;
 try{
  const cache=await tileCachePromise;
  // Both policies can read existing entries from the shared map cache.
  const streamed=streamedCache&&await streamCache.match(url);
  const cached=streamed||await cache?.match(url).catch(()=>null);
  if(cached){
   try{
    const image=await decodeBlob(await cached.blob(),timeout);
    if(image||!streamedCache)return image;
   }catch(error){
    timeout?.throwIfAborted();
    if(!streamedCache){cache.delete(url).catch(()=>{});throw error;}
   }
   // A damaged streamed entry can be repaired by fresh demand. Never
   // delete by slot here because another writer may have replaced it.
  }
  timeout?.throwIfAborted();
  if(availability&&await availability.missing(url))throw Object.assign(new Error("No native imagery"),{status:404});
  const response=await fetchSceneryImage(url,timeout);
  const save=!streamedCache&&cache&&!speculative?response.clone():null;
  const blob=await response.blob();
  const image=await decodeBlob(blob,timeout);
  if(!image)return null;
  if(streamedCache&&!speculative&&!/\bno-store\b/i.test(response.headers.get('Cache-Control')??'')&&response.headers.get('Vary')!=='*'){
   void streamCache.save(url,blob);
  }
  if(save)cache.put(url,save).catch(()=>{});
  return image;
 }catch(error){
  signal?.throwIfAborted();
  if(streamedCache||url.endsWith('?blankTile=false')||url.startsWith('/api/ign-imagery/')||url.startsWith('/api/wasserkuppe-imagery/'))throw error;
  return decodeImage(url);
 }
}
