// Diagnostic only. Babylon owns all timestamp queries and asynchronous
// readbacks. Never synchronize the CPU with the GPU to complete a sample.
const transferStats=()=>({pages:0,copies:0,copiedBytes:0,bypassedBytes:0});
export function createFlightGpu(engine,canvas){
 const samples=new Map(),counters=new Map(),seen=new WeakMap();
 const live=new Set();
 let frames,traffic,omitted,previous,allocations,workload,lastSubmit,lastGroup;
 function reset(){
  samples.clear();frames=omitted=0;
  traffic={near:transferStats(),far:transferStats()};
  allocations={liveBytes:0,peakBytes:0,created:0,retired:0};
  previous=null;
  workload={};lastSubmit=lastGroup=undefined;
 }
 reset();
 function compute(shader){
  if(shader.gpuTimeInFrame)counters.set(shader.name,shader.gpuTimeInFrame.counter);
 }
 function record(name,counter){
  if(!counter?.count||seen.get(counter)===counter.count)return;
  seen.set(counter,counter.count);
  const ms=counter.current/1e6;
  if(!Number.isFinite(ms)||ms<0)return;
  let entry=samples.get(name);
  if(!entry)samples.set(name,entry={count:0,values:[]});
  // Keep zeroes. A very short pass can be below timestamp precision.
  entry.values[entry.count++%240]=ms;
 }
 function inventory(scene){
  live.clear();
  let bytes=0;
  function add(buffer){
   if(!buffer||live.has(buffer.uniqueId))return;
   live.add(buffer.uniqueId);
   bytes+=buffer.capacity;
  }
  for(const storage of engine._storageBuffers??[])add(storage.getBuffer());
  const storageBytes=bytes;
  for(const mesh of scene.meshes)if(mesh.name.startsWith('Forest LOD '))add(mesh.getVertexBuffer('world0')?.getBuffer());
  if(previous){
   for(const id of live)if(!previous.has(id))allocations.created++;
   for(const id of previous)if(!live.has(id))allocations.retired++;
  }
  previous=new Set(live);
  allocations.liveBytes=bytes;
  allocations.storageBytes=storageBytes;
  allocations.privateForestBytes=bytes-storageBytes;
  allocations.peakBytes=Math.max(allocations.peakBytes,bytes);
 }
 function sample(scene,landscape,sky){
  if(frames++%30===0)inventory(scene);
  for(const [name,counter] of counters)record('compute/'+name,counter);
  record('main',engine.gpuTimeInFrameForMainPass?.counter);
  // Submission intervals describe CPU pacing. Delayed GPU observations
  // cannot be assigned to the frame in which the counter becomes visible.
  const now=performance.now();
  if(lastGroup){
   const gap=now-lastSubmit;
   lastGroup.intervals++;
   if(gap>25)lastGroup.over25++;
   lastGroup.maxMs=Math.max(lastGroup.maxMs,gap);
  }
  lastSubmit=now;
  let water=false,filter=false;
  for(const target of scene.customRenderTargets){
   const role=scene.flightGraph?.role(target)??'external';
   if(role==='water')water=true;
   if(role==='filter')filter=true;
   record(role+'/'+target.name,target.renderTarget?.gpuTimeInFrame?.counter);
  }
  const group=water?(filter?'both':'water'):(filter?'filter':'other');
  lastGroup=workload[group]??={scheduled:0,intervals:0,over25:0,maxMs:0};
  lastGroup.scheduled++;
  // For controlled subtraction only. Rebuild the normal list each frame
  // via updatePassList. Keep the same camera, residency and compute work.
  const list=landscape?.renderList;
  if(!api.omit||!list)return;
  let n=0;
  for(const mesh of list){
   if(api.omit==='forest'?mesh.name.startsWith('Forest LOD '):
      api.omit==='near'?(mesh.name==='Forest LOD 0'||mesh.name==='Forest LOD 1'):
      api.omit==='far'?(mesh.name==='Forest LOD 2'||mesh.name==='Forest LOD 3'):
      api.omit==='terrain'?mesh.name==='Terrain':api.omit==='sky'&&mesh===sky)omitted++;
   else list[n++]=mesh;
  }
  list.length=n;
 }
 function transfer(kind,size,shared){
  const t=traffic[kind];
  t.pages++;
  if(shared)t.bypassedBytes+=size;
  else{t.copies++;t.copiedBytes+=size;}
 }
 function snapshot(){
  const passes={};
  for(const [key,{count,values}] of samples){
   const sorted=values.slice().sort((a,b)=>a-b);
   const percentile=p=>sorted[Math.ceil(sorted.length*p)-1];
   passes[key]={count,medianMs:percentile(.5),p95Ms:percentile(.95)};
  }
  return {frames,timestamps:!!engine.enableGPUTimingMeasurements,omit:api.omit,omitted,passes,
   workload:structuredClone(workload),traffic:structuredClone(traffic),allocations:{...allocations}};
 }
 const api={compute,sample,transfer,snapshot,reset,omit:null,dispose(){
  counters.clear();samples.clear();live.clear();previous=null;
  delete canvas.flightGpu;delete engine.flightGpu;
 }};
 canvas.flightGpu={snapshot,reset,omit(value){
  if(![null,'forest','near','far','terrain','sky'].includes(value))throw Error('Unknown landscape diagnostic');
  api.omit=value;
 }};
 return api;
}
