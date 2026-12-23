import {createHydroStream} from '../water/hydro-stream.js';
import {createSR16Sampler,createSR16Tile} from './sr16.js';
import {readRasterTile} from './raster-tile.js';

const base='/scenery/m26/forest/';

// SR16 tiles use UTM cells, with tile rows increasing northwards. Only
// window selection extrapolates the central fit. Sampling always uses the
// precise per-tile transform and keeps the original departure tile first.
export function createRegionalForest(site,local,{signal,fetchTile=fetch}={}){
 const tiles=new Map(),stats={bytes:0,pending:true,failed:0,loads:0,tiles:0,revision:0};
 let stream,grid,sampler,span,indexPending=false,indexFailures=0,retry=0,refresh=0,previous=0;
 function changed(){
  sampler=createSR16Sampler(site,[...tiles.values()]);
  stats.bytes=sampler.byteLength;
  stats.tiles=tiles.size;
 }
 async function start(){
  indexPending=true;
  try{
   const response=await fetchTile(base+'index.json',{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
   if(!response.ok)throw Error('Forest index HTTP '+response.status);
   const meta=new Map((await response.json()).tiles.map(t=>[t.id,t]));
   if(signal.aborted)return;
   const center=meta.get('0_0');
   span=center.width;
   grid=createSR16Sampler(site,[center]).gridAt;
   stream=createHydroStream({
    manifest:{span,tiles:meta.keys()},
    async load(id,cancel){
     const tile=meta.get(id);
     const bytes=await readRasterTile(base+id+'.bin',tile.bytes,AbortSignal.any([cancel,AbortSignal.timeout(15000)]),fetchTile);
     return createSR16Tile(tile,bytes);
    },
    onAdd(tile,id){tiles.set(id,tile);changed();},
    onRemove(_,id){tiles.delete(id);changed();}
   });
  }catch(error){
   if(!signal.aborted){
    stats.failed=++indexFailures;retry=performance.now()+10000;
    console.warn('Regional forest unavailable',error);
   }
  }finally{indexPending=false;}
 }
 function update(x,z,now){
  if(signal.aborted)return;
  if(!stream){
   if(!indexPending&&now>=retry)void start();
   stats.pending=indexPending;
   return;
  }
  if(now<refresh&&!stats.pending)return;
  refresh=now+500;
  const {col,row}=grid(x,z);
  stream.update({x:col,z:span-row});
  const s=stream.stats;
  stats.pending=s.inFlight>0;
  stats.loads=s.loaded;
  stats.failed=indexFailures+s.failed;
  stats.evicted=s.evicted;
  if(!stats.pending&&previous!==stats.loads){
   previous=stats.loads;
   stats.revision++;
  }
 }
 signal.addEventListener('abort',()=>stream?.dispose(),{once:true});
 return {stats,update,sample:(x,z)=>local?.(x,z)||sampler?.(x,z)||0};
}
