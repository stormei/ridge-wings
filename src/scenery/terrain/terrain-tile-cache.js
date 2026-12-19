// All streamed zoom levels share a bounded key space. Each context maintains
// local recency. A stale index from another tab may cost a miss, never a
// different tile. Only the response itself can confirm the stored URL.
const name='flightline-bjorli-tiles-v2';
const tag='X-Flightline-Tile';
const capacity=4096;
const maxBytes=128*1024;
const maxWrites=32;

export function createTileCache(){
 let opened,writes=0;
 const directory=new Map(),free=[];
 const prefix=globalThis.location?.origin+'/__flightline/bjorli/';
 async function recover(){
  const cache=await globalThis.caches?.open(name);
  if(!cache)return;
  // Rebuild once from request metadata, without opening thousands of bodies.
  const used=new Set();
  for(const key of await cache.keys?.()??[]){
   if(!key.url.startsWith(prefix))continue;
   const slot=Number(key.url.slice(prefix.length)),url=key.headers.get(tag);
   if(!url||directory.has(url)||!Number.isInteger(slot)||slot<0||slot>=capacity||key.url!==prefix+slot)continue;
   directory.set(url,slot);
   used.add(slot);
  }
  for(let i=capacity-1;i>=0;i--)if(!used.has(i))free.push(i);
  return cache;
 }
 function open(){
  return opened??=recover().catch(()=>null);
 }
 function reserve(url){
  let slot=directory.get(url);
  if(slot!==undefined)directory.delete(url);
  else if(free.length)slot=free.pop();
  else{
   const oldest=directory.keys().next().value;
   slot=directory.get(oldest);
   directory.delete(oldest);
  }
  directory.set(url,slot);
  return slot;
 }
 return {
  async match(url){
   try{
    const cache=await open(),slot=directory.get(url);
    if(!cache||slot===undefined)return;
    const hit=await cache.match(prefix+slot);
    if(hit?.headers.get(tag)===url){
     if(directory.get(url)===slot)reserve(url);
     return hit;
    }
   }catch{} // Storage failure must not prevent a network request.
  },
  async save(url,blob){
   if(!blob.size||blob.size>maxBytes||writes>=maxWrites)return;
   writes++;
   try{
    const cache=await open();
    if(!cache)return;
    const slot=reserve(url);
    const headers={[tag]:url};
    // Store both tags atomically. Rebuilding the response prevents provider
    // Vary headers from multiplying keys in a slot.
    await cache.put(new Request(prefix+slot,{headers}),new Response(blob,{headers}));
   }catch{} // Quota, private mode or lost storage. No retained retry queue.
   finally{writes--;}
  }
 };
}
