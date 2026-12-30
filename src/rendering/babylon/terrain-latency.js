import {BufferUsage,MapMode} from '@babylonjs/core/Engines/WebGPU/webgpuConstants.js';

// Profiling only. Timestamp boundaries use one-workgroup marker passes because
// WebGPU copy commands have no pass-level timestamp descriptor.
const markers=new WeakMap();
function stamp(device,encoder,querySet,index){
 let pipeline=markers.get(device);
 if(!pipeline&&device.createComputePipeline){
  pipeline=device.createComputePipeline({layout:'auto',compute:{entryPoint:'mark',
   module:device.createShaderModule({code:'@compute @workgroup_size(1) fn mark() {}'})}});
  markers.set(device,pipeline);
 }
 const pass=encoder.beginComputePass({timestampWrites:{querySet,beginningOfPassWriteIndex:index}});
 try{
  if(pipeline){
   pass.setPipeline(pipeline);
   pass.dispatchWorkgroups(1);
  }
 }finally{pass.end();}
}

export function createTerrainLatency(engine,
 enabled=new URLSearchParams(globalThis.location?.search).get('atlaslatency')==='1',
 now=()=>performance.now()){
 if(!enabled)return null;
 const canvas=engine.getRenderingCanvas();
 const rows=[],active=new Set();
 let dropped=0,failed=0,disposed=false;
 const capable=()=>!!engine._device?.features?.has('timestamp-query');
 const snapshot=()=>({timestampQuery:capable(),pending:active.size,dropped,failed,rows:rows.slice()});
 const view={snapshot};
 if(canvas)canvas.atlasLatency=view;

 function begin(source,region,hidden=false){
  if(disposed)return null;
  if(active.size>=8){dropped++;return null;}
  const device=engine._device,{width,height}=source.image;
  const row={startMs:now(),hidden,frame:engine.frameId,version:source.version,width,kind:region?'partial':'full',
   bytes:4*(width*height-(region?(region.reused??region.width*region.height):0)),
   shiftCpuMs:null,stripsCpuMs:null,mipCpuMs:null,fullCpuMs:null,queueMs:null,
   shiftGpuMs:null,stripsGpuMs:null,mipGpuMs:null,
   timestampsNs:null,timing:!region?'full':capable()?'unread':'unsupported'};
  let query,resolve,read,after,hasMips=false,invalid=false;
  function release(){
   query?.destroy();
   resolve?.destroy();
   read?.destroy();
   query=resolve=read=after=null;
  }
  function cancel(){active.delete(cancel);release();}
  active.add(cancel);
  if(region&&capable()){
   try{
    query=device.createQuerySet({type:'timestamp',count:5});
    resolve=device.createBuffer({size:40,usage:BufferUsage.QueryResolve|BufferUsage.CopySrc});
    read=device.createBuffer({size:40,usage:BufferUsage.MapRead|BufferUsage.CopyDst});
   }catch{failed++;release();}
  }
  let start=now();
  function shift(encoder){
   if(query)try{stamp(device,encoder,query,0);}catch{failed++;release();}
   start=now();
  }
  function shifted(encoder){
   if(query)try{stamp(device,encoder,query,1);}catch{failed++;invalid=true;}
  }
  function submitted(){
   const end=now();
   row.shiftCpuMs=end-start;
   start=end;
  }
  function stripsDone(){
   row.stripsCpuMs=now()-start;
   if(query&&!invalid)try{
    after=device.createCommandEncoder({label:'Terrain latency'});
    stamp(device,after,query,2);
   }catch{failed++;invalid=true;}
  }
  function mips(internal){
   // Babylon normally defers these passes on the frame encoder. In
   // diagnostic mode isolate them so the query can resolve without a flush.
   if(query&&!invalid&&typeof engine._generateMipmaps==='function'){
    try{
     stamp(device,after,query,3);
     const t=now();
     engine._generateMipmaps(internal,after);
     row.mipCpuMs=now()-t;
     stamp(device,after,query,4);
     device.queue.submit([after.finish()]);
     hasMips=true;
     return;
    }catch{failed++;invalid=true;}
   }
   const t=now();
   engine.generateMipmaps(internal);
   row.mipCpuMs=now()-t;
  }
  async function finish(){
   try{
    if(!region)row.fullCpuMs=now()-start;
    if(query&&!invalid){
     const count=hasMips?5:3;
     if(hasMips)after=device.createCommandEncoder({label:'Terrain query resolve'});
     after.resolveQuerySet(query,0,count,resolve,0);
     after.copyBufferToBuffer(resolve,0,read,0,count*8);
     device.queue.submit([after.finish()]);
    }
    const queued=now();
    // Includes older queue work and browser callback delay. No waiting on
    // the render path. Read the timestamps independently of the fence.
    const fence=device.queue.onSubmittedWorkDone().then(()=>{row.queueMs=now()-queued;});
    const jobs=[fence];
    if(query&&!invalid)jobs.push(read.mapAsync(MapMode.Read).then(()=>{
     if(disposed)return;
     const t=new BigUint64Array(read.getMappedRange());
     row.timestampsNs=Array.from(t.slice(0,hasMips?5:3),String);
     row.timing=row.timestampsNs.every(v=>v==='0')?'zero':
      row.timestampsNs.some((_,i)=>i&&t[i]<t[i-1])?'decreasing':
      row.timestampsNs.every(v=>v===row.timestampsNs[0])?'equal':'read';
     const span=(a,b)=>t[b]>t[a]?Number(t[b]-t[a])/1e6:null;
     row.shiftGpuMs=span(0,1);
     row.stripsGpuMs=span(1,2);
     if(hasMips)row.mipGpuMs=span(3,4);
     read.unmap();
    }));
    const results=await Promise.allSettled(jobs);
    if(results.some(r=>r.status==='rejected'))failed++;
   }catch{failed++;}
   finally{
    cancel();
    if(!disposed){
     if(rows.length===512)rows.shift();
     rows.push(row);
    }
   }
  }
  return {shift,shifted,submitted,stripsDone,mips,finish,cancel};
 }
 return {begin,snapshot,dispose(){
  disposed=true;
  for(const cancel of active)cancel();
  if(canvas?.atlasLatency===view)delete canvas.atlasLatency;
 }};
}
