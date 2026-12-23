// Kartverket NHM in the Bjorli east/south frame. Shared boundary nodes,
// north row first, decimetres + 1000. Do not publish to the contact cache.
import {BJORLI_DTM10_HALF_EXTENT_M} from '../bjorli/bjorli-dtm10.js';

const lat=62.235,lon=8.245278,eastScale=111320*Math.cos(lat*Math.PI/180);
const root='/terrain/alpine/',span=8000,step=10,size=span/step+1;
const fade=240,capacity=12;
// Numeric keys avoid constructing strings at every vertex.
const key=(ix,iz)=>ix+iz*65536;
const height=(p,h)=>p===65535?h:(p-1000)*.1;
const smooth=t=>t*t*(3-2*t);

export function sampleAlpineDetail(tiles,x,z,fallback,outer){
 const localDistance=Math.max(Math.abs(x),Math.abs(z))-BJORLI_DTM10_HALF_EXTENT_M;
 if(localDistance<=0||!tiles.size)return fallback;
 const ix=Math.floor(x/span),iz=Math.floor(z/span);
 const id=key(ix,iz),tile=tiles.get(id);
 if(!tile)return fallback;
 const u=x-ix*span,v=z-iz*span;
 let margin=Math.min(localDistance,fade);
 // Include missing diagonals at concave corners so either one-sided limit
 // of a shared edge gives the same coverage.
 const dx=Math.min(u,span-u),dz=Math.min(v,span-v);
 const nx=u<span/2?-1:1,nz=v<span/2?-65536:65536;
 if(dx<fade&&!tiles.has(id+nx))margin=Math.min(dx,margin);
 if(dz<fade&&!tiles.has(id+nz))margin=Math.min(dz,margin);
 if(dx<fade&&dz<fade&&!tiles.has(id+nx+nz))margin=Math.min(Math.hypot(dx,dz),margin);
 let weight=smooth(margin/fade);
 if(outer){
  const d=Math.min(x-outer.minX,outer.maxX-x,z-outer.minZ,outer.maxZ-z);
  if(d<=0)return fallback;
  weight*=smooth(Math.min(1,d/800));
 }
 const i=Math.min(size-2,Math.floor(u/step)),j=Math.min(size-2,Math.floor(v/step));
 const fx=u/step-i,fz=v/step-j,p=j*size+i,q=p+size;
 // Substitute the base surface at individual void taps to blend back
 // continuously even if just one corner is missing.
 const a=height(tile[p],fallback)*(1-fx)+height(tile[p+1],fallback)*fx;
 const b=height(tile[q],fallback)*(1-fx)+height(tile[q+1],fallback)*fx;
 if(weight===1)return a*(1-fz)+b*fz;
 return fallback+weight*(a*(1-fz)+b*fz-fallback);
}

async function read(path,signal){
 const response=await fetch(root+path,{signal});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response;
}
async function decode(tile,signal){
 const response=await read(tile.file,signal);
 const image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
 try{
  signal.throwIfAborted();
  if(image.width!==size||image.height!==size)throw Error('Unexpected elevation image dimensions');
  const ctx=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,size,size).data;
  const data=new Uint16Array(size*size);
  for(let i=0;i<data.length;i++)data[i]=rgba[4*i]*256+rgba[4*i+1];
  return data;
 }finally{image.close();}
}

export function createAlpineDetail({manifest,load=decode}={}){
 const controller=new AbortController(),signal=controller.signal;
 const tiles=new Map(),pending=new Map(),queue=[],outer=new WeakMap(),sent=new Set();
 const stats={loads:0,failed:0,resident:0,bytes:0,evicted:0,workerBytes:0};
 let index,active=0;
 const deadline=()=>AbortSignal.any([signal,AbortSignal.timeout(8000)]);
 async function list(){
  try{
   const pack=manifest??await (await read('manifest.json',deadline())).json();
   // Never fetch wholly local sheets, even as halo. The immutable airfield
   // DTM takes precedence throughout the central 16 km square.
   return pack.tiles.filter(({ix,iz})=>Math.max(-ix,ix+1,-iz,iz+1)*span>BJORLI_DTM10_HALF_EXTENT_M);
  }catch(error){
   if(!signal.aborted){stats.failed++;console.warn('Alpine elevation unavailable',error);}
   return [];
  }
 }
 async function run(){
  if(active>=2||!queue.length)return;
  const {id,tile,done}=queue.shift();
  active++;
  try{
   stats.loads++;
   const stop=deadline(),data=await load(tile,stop);
   stop.throwIfAborted();
   if(!(data instanceof Uint16Array)||data.length!==size*size)throw Error('Invalid elevation grid');
   if(tiles.size>=capacity){
    tiles.delete(tiles.keys().next().value);
    stats.evicted++;
   }
   tiles.set(id,data);
   stats.resident=tiles.size;
   stats.bytes=tiles.size*data.byteLength;
  }catch(error){
   if(!signal.aborted){stats.failed++;console.warn('Using base elevation for '+tile.file,error);}
  }finally{
   pending.delete(id);active--;done();void run();
  }
 }
 function request(tile){
  const id=key(tile.ix,tile.iz);
  if(tiles.has(id)){
   const cached=tiles.get(id);
   tiles.delete(id);tiles.set(id,cached);
   return;
  }
  if(!pending.has(id)){
   pending.set(id,new Promise(done=>queue.push({id,tile,done})));
   void run();
  }
  return pending.get(id);
 }
 async function ensure(lod,lon0,lon1,lat0,lat1){
  if(signal.aborted||lod.zoom<14)return;
  const minX=(lon0-lon)*eastScale,maxX=(lon1-lon)*eastScale;
  const minZ=(lat-lat0)*111320,maxZ=(lat-lat1)*111320;
  if(lod.zoom===14)outer.set(lod,{minX,maxX,minZ,maxZ});
  // Halo covers both the lateral blend and one normal texel.
  const pad=fade+120;
  if(Math.max(-minX,maxX,-minZ,maxZ)+pad<=BJORLI_DTM10_HALF_EXTENT_M)return;
  const sheets=await (index??=list());
  if(signal.aborted)return;
  const demand=sheets.filter(({ix,iz})=>ix*span<maxX+pad&&(ix+1)*span>minX-pad&&
   iz*span<maxZ+pad&&(iz+1)*span>minZ-pad);
  await Promise.all(demand.map(request));
 }
 return {ensure,stats,
  // Read-only snapshot for the cockpit relief worker. Leave streaming LRU order intact.
  resident(ix,iz){return tiles.get(key(ix,iz));},
  sample(x,z,h,lod){
   return lod?.zoom<14?h:sampleAlpineDetail(tiles,x,z,h,outer.get(lod));
  },
  // Messages arrive in order on the flight's sole grid worker. Structured
  // cloning only new sheets leaves a complete main-thread fallback.
  delta(lod){
   if(lod.zoom<14)return;
   const remove=[],add=new Map();
   for(const id of sent)if(!tiles.has(id)){remove.push(id);sent.delete(id);}
   for(const [id,data] of tiles)if(!sent.has(id)){
    sent.add(id);add.set(id,data);stats.workerBytes+=data.byteLength;
   }
   return {remove,add,outer:outer.get(lod)};
  },
  dispose(){
   controller.abort();
   for(const {done} of queue.splice(0))done();
   pending.clear();tiles.clear();sent.clear();
   stats.resident=stats.bytes=0;
  }
 };
}
