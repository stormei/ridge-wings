// Share the original tile cache, imagery fallback and request policy between
// the flight and the Bjorli bitmap worker. Predictions never write the cache.
const tileCachePromise='caches' in globalThis?caches.open('flightline-map-tiles-v1').catch(()=>null):Promise.resolve(null);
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
export async function decodeTile(url,signal,speculative=false){
 const timeout=signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):undefined;
 try{
  const cache=await tileCachePromise;
  const cached=await cache?.match(url).catch(()=>null);
  const response=cached||await fetchSceneryImage(url,timeout);
  const save=cache&&!cached&&!speculative?response.clone():null;
  const blob=await response.blob();
  let image;
  if(typeof createImageBitmap==='function'){try{image=await createImageBitmap(blob);}catch{}}
  if(timeout?.aborted){image?.close();throw timeout.reason;}
  if(!image){
   // Workers can transfer a bitmap, but only the window has Image.
   if(typeof Image==='undefined')return null;
   try{image=await decodeImage(URL.createObjectURL(blob),true);}
   catch(error){if(cached)cache.delete(url).catch(()=>{});throw error;}
  }
  if(save)cache.put(url,save).catch(()=>{});
  return image;
 }catch(error){
  if(signal||url.endsWith('?blankTile=false')||url.startsWith('/api/ign-imagery/')||url.startsWith('/api/wasserkuppe-imagery/'))throw error;
  return decodeImage(url);
 }
}
