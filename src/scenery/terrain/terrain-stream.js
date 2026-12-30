const MiB=1024*1024;
const tileBytes=256*256*4;

// Predict the next anchor crossing of each visible ring, not a corridor of
// every tile between here and the horizon. Keep the current full circle of
// photography available when a glider turns back to stay in a thermal.
export function incomingTerrainTiles({x,z,vx,vz,rings,track},{tileXY,airport,urlFor,seconds=20,limit=24}){
 const urls=new Set();
 if(![x,z,vx,vz].every(Number.isFinite)||Math.hypot(vx,vz)<3||limit<1)return urls;
 const lonScale=111320*Math.cos(airport.lat*Math.PI/180);
 const visible=rings.filter(r=>r.ix==null&&r.iy==null&&Number.isInteger(r.startX)&&Number.isInteger(r.startY)&&r.mesh?.visible!==false);
 // Use the same rounded quarter-ring alignment as updateImageryLod. A ring
 // already behind the aircraft gets priority over a still-distant crossing.
 const crossed=new Set();
 for(let t=0;t<=seconds;t+=2){
  const point=track?.circling?track.offset(t):null;
  const lat=airport.lat-(z+(point?.z??vz*t))/111320,lon=airport.lon+(x+(point?.x??vx*t))/lonScale;
  for(const ring of visible){
   if(crossed.has(ring))continue;
   const {zoom,count,startX,startY}=ring,step=Math.max(1,Math.floor(count/4));
   const center=tileXY(lat,lon,zoom);
   const left=Math.round(center.x/step)*step-count/2,top=Math.round(center.y/step)*step-count/2;
   if(left===startX&&top===startY)continue;
   crossed.add(ring);
   for(let iy=top;iy<top+count;iy++)for(let ix=left;ix<left+count;ix++){
    if(ix>=startX&&ix<startX+count&&iy>=startY&&iy<startY+count)continue;
    urls.add(urlFor(zoom,ix,iy));
    if(urls.size>=limit)return urls;
   }
  }
 }
 return urls;
}

// The physical ground query, grid worker and edge morpher share these heights.
// Make the limit soft while data is in use; z10/11 are the permanent base,
// including z11 used by the cloud worker. Promote active detail on every trim.
function trimDetail(cache,rings,budget,stats,incoming){
 // Unknown legacy callers may be building anywhere. The Bjorli runtime
 // reserves exact incoming footprints, so overlapping builds cannot starve
 // eviction. Include focus requests even though they are outside rings.
 if(rings.some(r=>r.loading&&!incoming.has(r)))return;
 const pinned=new Set();
 for(const {startX,startY,zoom,count,heightZoom,normalSize} of [...rings,...incoming.values()]){
  if(!Number.isInteger(startX)||!Number.isInteger(startY))continue;
  const scale=2**(heightZoom-zoom);
  // North/south Mercator round trips can put an exact boundary just into
  // the preceding tile. Include both sides, as in ensureElevationTiles.
  const halo=normalSize>1?count*scale/(normalSize-1):0;
  for(let y=Math.floor(startY*scale-halo-1e-8);y<=Math.floor((startY+count)*scale+halo);y++)
   for(let x=Math.floor(startX*scale-halo);x<=Math.floor((startX+count)*scale+halo);x++)
    pinned.add(heightZoom+'/'+x+'/'+y);
 }
 let bytes=0;
 const cold=[];
 for(const [key,data] of cache){
  if(!data||(!key.startsWith('12/')&&!key.startsWith('13/')))continue;
  bytes+=data.byteLength;
  if(!pinned.has(key))cold.push(key);
 }
 for(const key of cold){
  if(bytes<=budget)break;
  bytes-=cache.get(key).byteLength;
  cache.delete(key);
  stats.heightEvictions++;
 }
 for(const key of pinned){
  const data=cache.get(key);
  if(data){cache.delete(key);cache.set(key,data);}
 }
 stats.heightBytes=bytes;
}

export function createTerrainStream({load,tileXY,airport,urlFor,seconds=20,concurrency=12,departureConcurrency=concurrency,
 decodedBudget=48*MiB,prefetchBudget=6*MiB,heightBudget=48*MiB}){
 const budget=Math.min(prefetchBudget,decodedBudget);
 const limit=Math.min(24,Math.floor(budget/tileBytes));
 const normalLimit=Math.max(1,Math.floor(concurrency));
 // Keep the initial mosaic and elevation reads moving while the aircraft
 // loads. Existing requests drain naturally when the flight starts.
 let maxActive=Math.max(normalLimit,Math.floor(departureConcurrency));
 const incoming=new Map(),heightJobs=new Map();
 const pending=new Map(),decoded=new Map(),unused=new Set(),misses=new Set();
 let plan=new Set(),active=0,speculative=0,bytes=0,unusedBytes=0,disposed=false;
 const stats={heightJoins:0,loaded:0,failed:0,closed:0,totalLoadMs:0,maxLoadMs:null,hits:0,joined:0,evictions:0,prefetched:0,prefetchHits:0,promoted:0,
  cancelled:0,unusedEvictions:0,failedPrefetch:0,heightBytes:0,heightEvictions:0};

 function close(image){
  if(image.close){image.close();stats.closed++;}
 }
 // A bitmap may be evicted before even the first awaiting reader resumes.
 // Retire it only after every registered reader finishes its draw or readback.
 function retire(entry){
  entry.retired=true;
  if(!entry.readers&&!entry.borrowed)close(entry.image);
 }
 function evict(url){
  const entry=decoded.get(url);
  decoded.delete(url);
  bytes-=entry.size;
  stats.evictions++;
  if(unused.delete(url)){
   unusedBytes-=entry.size;
   stats.unusedEvictions++;
  }
  retire(entry);
 }
 function remember(job,image){
  const entry=job.entry;
  entry.image=image;
  const size=image.width*image.height*4;
  if(!(size>0)||size>(job.speculative?budget:decodedBudget)){
   retire(entry);
   return;
  }
  // Demand takes precedence over unused forecasts. A forecast itself
  // uses normal LRU after respecting its smaller budget, so a full cache
  // can retain an entire incoming strip instead of cycling through one slot.
  if(job.speculative){
   while(unusedBytes+size>budget)evict(unused.values().next().value);
  }
  while(bytes+size>decodedBudget){
   evict(!job.speculative&&unused.size?unused.values().next().value:decoded.keys().next().value);
  }
  if(job.speculative){
   unused.add(job.url);
   unusedBytes+=size;
  }
  entry.size=size;
  decoded.set(job.url,entry);
  bytes+=size;
 }
 function enqueue(url,isPrediction){
  const job={url,speculative:isPrediction,controller:new AbortController(),started:false};
  job.promise=new Promise((resolve,reject)=>{job.resolve=resolve;job.reject=reject;});
  job.entry={promise:job.promise,readers:0,borrowed:false,retired:false};
  if(isPrediction)job.promise.catch(()=>{}); // Optional misses never block a ring.
  pending.set(url,job);
  return job;
 }
 function cancel(job){
  // Remove before abort so renewed demand never joins a doomed promise.
  pending.delete(job.url);
  if(job.speculative)stats.cancelled++;
  job.controller.abort();
  job.reject(job.controller.signal.reason);
 }
 async function run(job){
  const {url,controller:{signal}}=job;
  // Successful fetch + decode time, excluding queue delay and cache hits.
  const start=performance.now();
  job.started=true;
  active++;
  if(job.speculative){speculative++;stats.prefetched++;}
  try{
   const image=await load(url,signal,job.speculative);
   if(signal.aborted){close(image);return;}
   const elapsed=performance.now()-start;
   stats.loaded++;
   stats.totalLoadMs+=elapsed;
   stats.maxLoadMs=Math.max(stats.maxLoadMs??0,elapsed);
   remember(job,image);
   job.resolve(image);
  }catch(error){
   if(!signal.aborted){
    stats.failed++;
    if(job.speculative){stats.failedPrefetch++;misses.add(url);}
    job.reject(error);
   }
  }finally{
   if(pending.get(url)===job)pending.delete(url);
   active--;
   if(job.speculative)speculative--;
   pump();
  }
 }
 function pump(){
  if(disposed)return;
  // Only foreground work can queue in pending. A prediction becomes a job
  // when it actually gets an idle slot, with at most two in flight at once.
  for(const job of pending.values()){
   if(active>=maxActive)return;
   if(!job.started)run(job);
  }
  for(const url of plan){
   if(active>=maxActive||speculative>=2)return;
   plan.delete(url);
   if(!decoded.has(url)&&!pending.has(url))run(enqueue(url,true));
  }
 }
 function request(url){
  if(disposed)return {promise:Promise.reject(new DOMException('Terrain stream disposed','AbortError')),readers:0};
  plan.delete(url);
  const cached=decoded.get(url);
  if(cached){
   stats.hits++;
   if(unused.delete(url)){
    unusedBytes-=cached.size;
    stats.prefetchHits++;
   }
   decoded.delete(url);
   decoded.set(url,cached);
   return cached;
  }
  const shared=pending.get(url);
  if(shared){
   stats.joined++;
   if(shared.speculative){shared.speculative=false;speculative--;stats.promoted++;}
   return shared.entry;
  }
  // Backpressure applies even when aborting a decode; its slot stays taken
  // until the loader returns. A promoted prediction is never a victim.
  if(pending.size>=maxActive)for(const job of pending.values()){
   if(job.speculative){cancel(job);break;}
  }
  const job=enqueue(url,false);
  pump();
  return job.entry;
 }
 function loadImage(url){
  // Legacy load() callers can keep their bitmap for the stream lifetime.
  const entry=request(url);
  entry.borrowed=true;
  return entry.promise;
 }
 async function withImage(url,read){
  const entry=request(url);
  entry.readers++;
  try{
   const image=await entry.promise;
   return await read(image);
  }finally{
   entry.readers--;
   if(entry.retired&&!entry.borrowed&&!entry.readers)close(entry.image);
  }
 }
 function predict(flight){
  if(disposed)return;
  const horizon=flight.track&&!flight.pressure?Math.max(seconds,60):seconds;
  plan=incomingTerrainTiles(flight,{tileXY,airport,urlFor,seconds:horizon,limit:flight.pressure?Math.min(8,limit):limit});
  for(const job of pending.values())if(job.speculative&&!plan.has(job.url))cancel(job);
  // A repeatedly visible 404 is retried on actual demand, not every poll.
  for(const url of misses)if(!plan.has(url))misses.delete(url);
  // Retain the intersection with the new forecast before evicting stale tiles.
  for(const url of plan){
   const entry=decoded.get(url);
   if(entry||pending.has(url)||misses.has(url))plan.delete(url);
   if(unused.delete(url)){
    unused.add(url);
    decoded.delete(url);
    decoded.set(url,entry);
   }
  }
  pump();
 }
 return {load:loadImage,withImage,predict,
  finishDeparture(){maxActive=normalLimit;},
  beginHeightUpdate(lod,startX,startY){
   const {zoom,count,heightZoom,normalSize}=lod;
   incoming.set(lod,{startX,startY,zoom,count,heightZoom,normalSize});
  },
  endHeightUpdate(lod){incoming.delete(lod);},
  loadHeight(cache,key,read){
   if(disposed||cache.has(key))return Promise.resolve();
   if(heightJobs.has(key)){stats.heightJoins++;return heightJobs.get(key);}
   const job=Promise.resolve().then(read).then(data=>{
    if(!disposed)cache.set(key,data);
   }).finally(()=>heightJobs.delete(key));
   heightJobs.set(key,job);
   return job;
  },
  trimHeights:(cache,rings)=>trimDetail(cache,rings,heightBudget,stats,incoming),
  get stats(){return {...stats,heightRequests:heightJobs.size,heightUpdates:incoming.size,meanLoadMs:stats.loaded?stats.totalLoadMs/stats.loaded:null,pending:pending.size,active,decoded:decoded.size,decodedBytes:bytes,unused:unused.size,unusedBytes};},
  dispose(){
   disposed=true;
   for(const job of pending.values())cancel(job);
   for(const entry of decoded.values()){
    entry.borrowed=false;
    retire(entry);
   }
   incoming.clear();heightJobs.clear();plan.clear();decoded.clear();unused.clear();misses.clear();bytes=unusedBytes=0;
  }
 };
}
