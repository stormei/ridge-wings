// A fixed key space bounds the persistent working set across tabs and workers.
// Keep one 16×16 window per zoom, larger than each resident Bjorli ring.
// The two providers order x and y differently but both axes wrap at 16.
const name='flightline-bjorli-tiles-v2';
const maxBytes=128*1024;
const maxWrites=32;

export function tileSlot(url){
 const tile=url.match(/\/(\d{1,2})\/(\d+)\/(\d+)(\.png)?(?:\?.*)?$/);
 let slot;
 if(tile){
  const [,zoom,a,b,png]=tile;
  const layer=png?8+Number(zoom)%4:Number(zoom)%8;
  slot=256*layer+16*(Number(a)%16)+Number(b)%16;
 }else{
  // Keep non-XYZ URLs bounded too. A collision only causes a cache miss.
  slot=0;
  for(let i=0;i<url.length;i++)slot=(slot*31+url.charCodeAt(i))%3072;
 }
 return '/__flightline/bjorli/'+slot;
}

export function createTileCache(){
 let opened,writes=0;
 function open(){
  return opened??=Promise.resolve().then(()=>globalThis.caches?.open(name)).catch(()=>null);
 }
 return {
  async match(url){
   try{
    const cache=await open();
    const hit=await cache?.match(tileSlot(url));
    // Check the tag and body of the same atomic entry. A late writer in a
    // different tab can evict this tile but cannot return a different tile.
    if(hit?.headers.get('X-Flightline-Tile')===url)return hit;
   }catch{} // Storage failure must not prevent a network request.
  },
  async save(url,blob){
   if(!blob.size||blob.size>maxBytes||writes>=maxWrites)return;
   writes++;
   try{
    const cache=await open();
    // Store only decoded-success payloads. Rebuilding the response also
    // prevents provider Vary headers from multiplying keys in a slot.
    await cache?.put(tileSlot(url),new Response(blob,{headers:{'X-Flightline-Tile':url}}));
   }catch{} // Quota, private mode or lost storage. No retained retry queue.
   finally{writes--;}
  }
 };
}
