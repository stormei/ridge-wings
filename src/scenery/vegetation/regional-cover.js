import {readRasterTile} from './raster-tile.js';
import {WORLD_COVER_CLASSES,WORLD_COVER_BOUNDS} from './worldcover.js';

// Regional WorldCover at 1/3000 × 1/6000 degree. Keep the local launch
// raster at native resolution, and prepare beyond the 10 km tree range.
const side=1500,bytes=side*side/2;
export function createRegionalCover({lat,lon},local,{signal,fetchTile=fetch}={}){
  const dx=1/(111320*Math.cos(lat*Math.PI/180)),dz=1/111320;
  const [w,s,e,n]=WORLD_COVER_BOUNDS.bjorli;
  const missed=new Set(),cache=new Map(),pending=new Map(),retry=new Map();
  let wanted=new Set(),queue=[],stopped=false,lastX=Infinity,lastZ=Infinity,nextRetry=Infinity;
  const stats={tiles:0,loads:0,failed:0,pending:0,bytes:0,revision:0,inBounds:true};
  function sample(x,z){
    const u=lon+x*dx,v=lat-z*dz;
    if(u>=w&&u<e&&v>s&&v<=n)return local(x,z);
    const col=Math.floor(u*3000),row=Math.ceil(v*6000)-1;
    const tx=Math.floor(col/side),ty=Math.floor(row/side);
    const id=tx+ty*100,tile=cache.get(id);
    if(!tile){
      if(wanted.has(id))missed.add(id);
      return 0;
    }
    const i=(side-1-(row-ty*side))*side+col-tx*side;
    return WORLD_COVER_CLASSES[(tile[i>>1]>>((i&1)*4))&15]??0;
  }
  function pump(){
    while(!stopped&&pending.size<2&&queue.length){
      const {id,tx,ty}=queue.shift();
      const controller=new AbortController();
      pending.set(id,controller);
      const timer=setTimeout(()=>controller.abort(),15000);
      readRasterTile('/vegetation/region/'+tx+'_'+ty+'.bin',bytes,controller.signal,fetchTile)
        .then(data=>{
          if(stopped||!wanted.has(id))return;
          cache.set(id,data);stats.loads++;
          if(missed.delete(id))stats.revision++;
        }).catch(()=>{
          if(stopped||!wanted.has(id))return;
          stats.failed++;
          const deadline=performance.now()+10000;
          retry.set(id,deadline);nextRetry=Math.min(nextRetry,deadline);
        }).finally(()=>{
          clearTimeout(timer);
          pending.delete(id);
          pump();
        });
    }
    stats.pending=pending.size+queue.length;
    stats.tiles=cache.size;stats.bytes=cache.size*bytes;
  }
  function update(x,z,now=performance.now()){
    if(stopped||Math.max(Math.abs(x-lastX),Math.abs(z-lastZ))<500&&now<nextRetry)return;
    lastX=x;lastZ=z;nextRetry=Infinity;
    const u=lon+x*dx,v=lat-z*dz;
    const du=15000*dx,dv=15000*dz;
    stats.inBounds=u>=4&&u<12.5&&v>60&&v<=64.25&&!(u<6&&v>63);
    wanted=new Set();queue=[];
    for(let tx=Math.max(8,Math.floor((u-du)*2));tx<=Math.min(24,Math.floor((u+du)*2));tx++){
      for(let ty=Math.max(240,Math.ceil((v-dv)*4)-1);ty<=Math.min(256,Math.ceil((v+dv)*4)-1);ty++){
        if(tx<12&&ty>=252)continue; // Offshore N63E003 is absent in WorldCover.
        const id=tx+ty*100;
        wanted.add(id);
        if(cache.has(id)||pending.has(id))continue;
        if(retry.get(id)>now){nextRetry=Math.min(nextRetry,retry.get(id));continue;}
        retry.delete(id);
        queue.push({id,tx,ty,d:(tx+.5-u*2)**2+(ty+.5-v*4)**2});
      }
    }
    queue.sort((a,b)=>a.d-b.d);
    for(const entries of [cache,retry,missed])for(const id of entries.keys())if(!wanted.has(id))entries.delete(id);
    for(const [id,c] of pending)if(!wanted.has(id))c.abort();
    pump();
  }
  function dispose(){
    stopped=true;queue=[];cache.clear();retry.clear();missed.clear();
    for(const c of pending.values())c.abort();
    pump();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  if(signal?.aborted)dispose();
  return {stats,update,sample,dispose};
}
