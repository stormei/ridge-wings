// One active square around the eye plus a second projected two minutes ahead.
// Retain the outgoing footprint until its replacement is ready, within a hard cap.
export function createHydroStream({manifest,load,prepare=t=>t,onAdd=()=>{},onRemove=()=>{},now=Date.now}){
 const {span,tiles}=manifest,available=new Set(tiles),live=new Map(),pending=new Map(),retry=new Map();
 const stats={resident:0,inFlight:0,missing:0,failed:0,loaded:0,evicted:0,peak:0,cancelled:0};
 let wanted=new Set(),stopped=false;
 function drop(id){
  const tile=live.get(id);
  live.delete(id);onRemove(tile,id);stats.evicted++;
 }
 function pump(){
  if(stopped)return;
  for(const id of wanted){
   if(pending.size>=2)break;
   if(live.has(id)||pending.has(id)||retry.get(id)>now())continue;
   const controller=new AbortController();
   pending.set(id,controller);
   Promise.resolve().then(()=>load(id,controller.signal)).then(tile=>!controller.signal.aborted&&wanted.has(id)&&!stopped?prepare(tile,id):null)
    .then(tile=>{
     if(!tile||stopped||!wanted.has(id))return;
     onAdd(tile,id);live.set(id,tile);stats.loaded++;retry.delete(id);
    }).catch(error=>{
     if(!stopped&&!controller.signal.aborted&&wanted.has(id)){retry.set(id,now()+10000);stats.failed++;stats.error=String(error).slice(0,160);}
    }).finally(()=>{pending.delete(id);pump();});
  }
  const complete=[...wanted].every(id=>live.has(id));
  for(const id of live.keys())if(!wanted.has(id)&&(complete||live.size>18))drop(id);
  stats.resident=live.size;stats.inFlight=pending.size;stats.peak=Math.max(stats.peak,live.size);
  stats.waiting=[...wanted].filter(id=>!live.has(id)).length;
 }
 function update({x,z,vx=0,vz=0}){
  if(stopped)return;
  const next=new Set();
  for(const t of [0,120]){
   const i=Math.floor((x+vx*t)/span),j=Math.floor((z+vz*t)/span);
   next.add(i+'_'+j);
   for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)next.add(a+'_'+b);
  }
  wanted=new Set([...next].filter(id=>available.has(id)));
  // Keep a running worker job registered until it settles. A quick
  // return to the same tile must never overwrite its outstanding job.
  for(const [id,controller] of pending)if(!wanted.has(id)&&!controller.signal.aborted){
   controller.abort();stats.cancelled++;
  }
  stats.missing=next.size-wanted.size;
  for(const id of retry.keys())if(!wanted.has(id))retry.delete(id);
  pump();
 }
 return {stats,update,dispose(){
  stopped=true;wanted.clear();
  for(const controller of pending.values())controller.abort();
  for(const id of live.keys())drop(id);
  retry.clear();stats.resident=0;
 }};
}
