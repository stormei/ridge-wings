// Diagnostic only. All reported times use the page's performance clock, in ms.
import assert from 'node:assert/strict';

function install(){
 performance.mark('flightline-m9-start');
 const now=()=>performance.now(),events=[],controller=new AbortController();
 let dropped=0,active=true,workers=0,submitted=0,probes=0,pending=0,failed=0,skipped=0;
 const record=(type,at,ms,extra)=>{
  if(!active||window.m9First===undefined)return;
  if(events.length>=65536){dropped++;return;}
  events.push({type,at,ms,...extra});
 };
 const NativeWorker=window.Worker;
 window.Worker=class extends NativeWorker{
  constructor(...args){
   super(...args);
   const worker=++workers;
   this.addEventListener('message',()=>record('worker',now(),0,{worker}),{signal:controller.signal});
  }
 };
 const queue=globalThis.GPUQueue?.prototype,submit=queue?.submit;
 // Post a task alongside each queue fence. Keep both completion timestamps,
 // including short ones, separate from the M9 slow-event stream.
 const channel=new MessageChannel(),pairs=[];
 channel.port1.onmessage=({data})=>{
  if(active)pairs[data].dispatchMs=now()-pairs[data].at;
 };
 let lastQueue;
 if(submit)queue.submit=function(...args){
  const value=submit.apply(this,args);
  submitted++;
  lastQueue=this;
  return value;
 };
 const tasks=new PerformanceObserver(list=>{
  for(const entry of list.getEntries())record('task',entry.startTime,entry.duration);
 });
 tasks.observe({type:'longtask'});
 let previous,previousAt,lastDraw=-1,lastStalls,raf;
 function sample(){
  const data=document.querySelector('#game')?.dataset;
  if(data?.foundation&&previous!==data.foundation){
   const at=now(),current=JSON.parse(data.foundation).bindGroups?.resets;
   if(previous&&current>JSON.parse(previous).bindGroups?.resets)
    record('resetWindow',previousAt,at-previousAt);
   previous=data.foundation;
   previousAt=at;
  }
  if(data?.flightPassStalls&&lastStalls!==data.flightPassStalls){
   lastStalls=data.flightPassStalls;
   for(const draw of JSON.parse(lastStalls)){
    if(draw.frame<=lastDraw)continue;
    lastDraw=draw.frame;
    record('draw',draw.at,draw.cpu,{frame:draw.frame,stages:draw.stages,pipelines:draw.pipelines});
   }
  }
  // One completion sample covers all preceding submissions on this queue.
  if(lastQueue&&window.m9First!==undefined){
   if(pending<8&&pairs.length<65536){
    probes++;
    pending++;
    const at=now();
    const pair={at};
    channel.port2.postMessage(pairs.push(pair)-1);
    lastQueue.onSubmittedWorkDone().then(()=>{
     const ms=now()-at;
     pending--;
     if(active)pair.queueMs=ms;
     if(ms>=20)record('queue',at,ms);
    },()=>{pending--;failed++;});
   }else skipped++;
  }
  lastQueue=undefined;
  raf=requestAnimationFrame(sample);
 }
 raf=requestAnimationFrame(sample);
 window.m9Trace={
  bindReset(){record('reset',now(),0);},
  stop(){
   cancelAnimationFrame(raf);
   active=false;
   channel.port1.close();
   channel.port2.close();
   tasks.disconnect();
   controller.abort();
   window.Worker=NativeWorker;
   if(submit)queue.submit=submit;
   const anchor=performance.mark('flightline-m9-stop').startTime;
   const first=window.m9First;
   delete window.m9Trace;
   delete window.m9First;
   return {first,anchor,events,pairs,dropped,workers,submitted,probes,pending,failed,skipped};
  }
 };
}

// Chrome's tracing clock is monotonic microseconds. Only use complete GC
// intervals on the same renderer thread that emitted our user timing mark.
export function alignGC(trace,anchor){
 const mark=trace.find(e=>e.name==='flightline-m9-stop');
 assert.ok(mark,'Missing renderer clock anchor');
 return trace.filter(e=>e.ph==='X'&&e.pid===mark.pid&&e.tid===mark.tid&&e.dur>0&&
  /^(V8\.GC|MinorGC|MajorGC)/.test(e.name)).map(e=>({
   type:'gc',at:anchor+(e.ts-mark.ts)/1000,ms:e.dur/1000,name:e.name
  }));
}

export function correlate(results,{first,events,...meta}){
 assert.ok(Number.isFinite(first)&&results.length,'Missing first replay callback or checkpoints');
 const sorted=events.slice().sort((a,b)=>a.at-b.at);
 const slow=[],counts={},exposures={};
 let at=first,index=0,open=[],frames=0,over20=0,over50=0;
 for(const {gaps,motionMs} of results){
  for(const gap of gaps){
   assert.ok(Number.isFinite(gap)&&gap>0);
   const end=at+gap;
   while(index<sorted.length&&sorted[index].at<end)open.push(sorted[index++]);
   open=open.filter(e=>e.ms===0?e.at>=at:e.at+e.ms>at);
   const kinds=new Set(open.map(e=>e.type));
   for(const kind of kinds){
    const count=exposures[kind]??={frames:0,over20:0,over50:0};
    count.frames++;
    if(gap>20)count.over20++;
    if(gap>50)count.over50++;
   }
   if(gap>20)over20++;
   if(gap>50){
    over50++;
    if(slow.length<512)slow.push({index:frames,at,gap,signals:[...kinds],
     workers:open.filter(e=>e.type==='worker').length,
     details:open.filter(e=>e.type!=='worker').sort((a,b)=>b.ms-a.ms).slice(0,16)});
   }
   at=end;
   frames++;
  }
  assert.ok(Math.abs(at-first-motionMs)<.01,'Checkpoint clock mismatch');
 }
 for(const e of sorted)if(e.at>=first&&e.at<at)counts[e.type]=(counts[e.type]??0)+1;
 return {...meta,events:sorted,first,last:at,frames,over20,over50,counts,exposures,slow,omitted:over50-slow.length};
}

export async function startTrace(page,cdp){
 await page.addInitScript(install);
 const trace=[];
 let droppedGC=0;
 function receive({value}){
  for(const {name,pid,tid,ts,dur,ph} of value){
   if(name!=='flightline-m9-stop'&&name!=='flightline-m9-start'){
    if(ph!=='X'||!dur||!/^(V8\.GC|MinorGC|MajorGC)/.test(name))continue;
    if(trace.length>=65536){droppedGC++;continue;}
   }
   trace.push({name,pid,tid,ts,dur,ph});
  }
 }
 await cdp.send('Tracing.start',{categories:'-*,v8,blink.user_timing',options:'record-continuously',
  transferMode:'ReportEvents'});
 cdp.on('Tracing.dataCollected',receive);
 return async results=>{
  const complete=Promise.withResolvers();
  const finish=event=>complete.resolve(event);
  cdp.on('Tracing.tracingComplete',finish);
  try{
   let data;
   try{data=await page.evaluate(()=>window.m9Trace.stop());}
   finally{await cdp.send('Tracing.end');}
   const {dataLossOccurred}=await complete.promise;
   for(const event of alignGC(trace,data.anchor))data.events.push(event);
   data.startMarker=trace.some(e=>e.name==='flightline-m9-start');
   return correlate(results,{...data,droppedGC,dataLossOccurred});
  }finally{
   cdp.off('Tracing.dataCollected',receive);
   cdp.off('Tracing.tracingComplete',finish);
  }
 };
}
