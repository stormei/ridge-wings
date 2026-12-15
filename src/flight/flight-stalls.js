// Keep expensive asynchronous jobs separate from RAF work. A frame gap belongs
// to the previous frame and intervening jobs, not the frame just starting.
export function createFlightStallMonitor(canvas,{enabled=false,now=()=>performance.now(),resources=()=>({})}={}){
 if(!enabled)return {measure:(_,fn)=>fn(),frame(){},dispose(){}};
 const jobs=[],stalls=[],observers=[];let previous=null,previousResources=resources();
 const publish=()=>{
  // Observer delivery can follow the next RAF. Correlate again when late
  // entries arrive instead of permanently losing their attribution.
  for(const stall of stalls)stall.betweenFrames=jobs.filter(job=>job.start+job.duration>=stall.previousEnd&&job.start<=stall.at);
  canvas.dataset.flightStalls=JSON.stringify(stalls.slice(-80));canvas.dataset.flightAsyncWork=JSON.stringify(jobs.slice(-80));
 };
 const record=(name,start,duration,extra={})=>{if(duration>=8){jobs.push({name,start,duration,...extra});if(jobs.length>160)jobs.shift();publish();}};
 const supported=globalThis.PerformanceObserver?.supportedEntryTypes??[];
 canvas.dataset.flightStallObservers=supported.filter(type=>['longtask','long-animation-frame'].includes(type)).join(',')||'manual spans only';
 for(const type of ['longtask','long-animation-frame'])if(supported.includes(type)){
  const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries())record(type,entry.startTime,entry.duration,{scripts:entry.scripts?.map(script=>({name:script.sourceFunctionName,url:script.sourceURL,duration:script.duration,invoker:script.invoker}))});});
  observer.observe({type,buffered:true});observers.push(observer);
 }
 return {
  measure(name,fn){const start=now();try{return fn();}finally{record(name,start,now()-start);}},
  frame(frame){
   const current=resources();
   if(previous&&frame.now-previous.now>40){
    stalls.push({at:frame.now,previousEnd:previous.end,gap:frame.now-previous.now,previousCpu:previous.cpu,previousRender:previous.render,previousStages:previous.stages,
     betweenFrames:jobs.filter(job=>job.start+job.duration>=previous.end&&job.start<=frame.now),
     previousResources,resources:current});
    if(stalls.length>80)stalls.shift();publish();
   }
   previous={...frame,end:now()};previousResources=current;
  },dispose(){for(const observer of observers)observer.disconnect();}
 };
}
