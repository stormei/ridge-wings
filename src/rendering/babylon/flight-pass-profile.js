import {createStallTrace} from './stall-profile.js';

// CPU time from synchronizing the source graph to WebGPU submission. Bind
// spans are children of sceneRender. Texture uploads are children of their
// calling stage. They must not be added again to the frame total.
const round=n=>Math.round(n*100)/100;

export function createFlightPassProfile(canvas,now=()=>performance.now(),
 traceEnabled=new URLSearchParams(globalThis.location?.search).get('stalltrace')==='1'){
 const trace=traceEnabled?createStallTrace(canvas,now):null;
 const seen=new WeakSet(),data=canvas.dataset,stalls=[];
 // Cumulative logical bytes on packed aircraft passes, not GPU residency.
 const depthResources={bindings:0,duplicatePositionBytes:0,createdPositionBytes:0,reusedPositionBytes:0,shadowMaterials:0};
 const totals={},peaks={},gpuMs={},samples=new Map();
 let current,previous,markTime,initialPipelines,frames=0;
 function begin(frame){
  markTime=now();
  current={frame,at:markTime,stages:{},targets:{}};
  initialPipelines=Number(data.pipelinesSync)||0;
 }
 function mark(name){
  const at=now();
  current.stages[name]=round(at-markTime);
  markTime=at;
 }
 function measure(name,work){
  if(!current)return work();
  const start=now();
  try{return work();}
  finally{current.stages[name]=round((current.stages[name]||0)+now()-start);}
 }
 function watch(target,name=target?.name){
  if(!target||seen.has(target))return;
  seen.add(target);
  let start,lastCount=0;
  // One pair per bind. A ReflectionProbe renders all six faces inside it.
  target.onBeforeBindObservable.add(()=>{if(current)start=now();});
  target.onAfterUnbindObservable.add(()=>{
   if(current&&start!==undefined){
    const value=round(now()-start);
    current.targets[name]=(current.targets[name]||0)+value;
    // Babylon publishes delayed render-target timestamps in nanoseconds.
    // Keep the last valid sample separate from this frame's CPU times.
    const counter=target.renderTarget?.gpuTimeInFrame?.counter;
    if(counter?.count&&counter.count!==lastCount){
     lastCount=counter.count;
     const ms=counter.current/1e6;
     if(Number.isFinite(ms)&&ms>=.005){
      gpuMs[name]=round(ms);
      let window=samples.get(name);
      if(!window)samples.set(name,window={count:0,values:[]});
      window.values[window.count++%120]=ms;
     }
    }
    if(name==='Cockpit sky')canvas.flightViewTrack?.sampleSky?.(start,value,target);
   }
   start=undefined;
  });
 }
 function targets(scene,sun,panel){
  watch(sun,'Aircraft sun');
  watch(panel,'Cockpit sky');
  for(const target of scene.customRenderTargets){
   watch(target);
   if(trace)trace.schedule(scene.flightGraph?.role(target));
  }
 }
 function finish(draws,terrain){
  const end=now();
  current.cpu=round(end-current.at);
  current.draws=draws;
  current.terrain=terrain;
  current.pipelines=(Number(data.pipelinesSync)||0)-initialPipelines;
  trace?.submitted(current,end);
  if(previous){
   // A long interval may be caused by the previous submission or work
   // between renders. Keep those two times distinguishable.
   const gap=round(current.at-previous.at);
   if(previous.cpu>=25||gap>=40){
    stalls.push({...previous,gap});
    if(stalls.length>80)stalls.shift();
    data.flightPassStalls=JSON.stringify(stalls);
   }
  }
  frames++;
  for(const group of [current.stages,current.targets]){
   for(const key in group){
    totals[key]=(totals[key]||0)+group[key];
    peaks[key]=Math.max(peaks[key]||0,group[key]);
   }
  }
  if(frames===1||frames%60===0){
   const mean={};
   for(const key in totals)mean[key]=round(totals[key]/frames);
   const gpuMedianMs={},gpuSamples={};
   for(const [name,{count,values}] of samples){
    const sorted=values.slice().sort((a,b)=>a-b),middle=sorted.length>>1;
    gpuMedianMs[name]=round((sorted[middle]+sorted[(sorted.length-1)>>1])*.5);
    gpuSamples[name]=count;
   }
   data.flightPasses=JSON.stringify({frames,mean,peaks,gpuMs,gpuMedianMs,gpuSamples,depthResources,last:current});
  }
  previous=current;
  current=null;
 }
 data.flightPassStalls='[]';
 return {begin,mark,measure,targets,finish,depthResources,callback:trace?.callback,dispose:trace?.dispose};
}

// CPU wall intervals, never GPU timings. The optional object probe records
// stage totals and a bounded list of individual calls, not scene references.
export function createSyncProfile(canvas,now=()=>performance.now()){
 const rows=[],totals={};
 let start,discarded=0;
 const api={snapshot:()=>structuredClone({rows,totals,discarded})};
 canvas.syncProfile=api;
 return {
  begin(){start=now();},
  mark(frame,object,stage){
   const end=now(),ms=end-start;
   const group=totals[stage]??={calls:0,ms:0,max:0};
   group.calls++;
   group.ms+=ms;
   group.max=Math.max(group.max,ms);
   if(ms>=1){
    if(rows.length===512){rows.shift();discarded++;}
    const geometry=object.geometry,position=geometry?.attributes?.position;
    rows.push({frame,at:start,name:object.name||geometry?.name||object.type,stage,ms:round(ms),
     vertices:position?.count??0,terrain:!!object.userData?.compactTerrain,revision:position?.version??0});
   }
   start=now();
  },
  dispose(){if(canvas.syncProfile===api)delete canvas.syncProfile;}
 };
}
