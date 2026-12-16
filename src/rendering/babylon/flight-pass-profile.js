// CPU time from synchronizing the source graph to WebGPU submission. Bind
// spans are children of sceneRender. Texture uploads are children of their
// calling stage. They must not be added again to the frame total.
const round=n=>Math.round(n*100)/100;

export function createFlightPassProfile(canvas,now=()=>performance.now()){
 const seen=new WeakSet(),data=canvas.dataset,stalls=[];
 const totals={},peaks={};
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
  let start;
  // One pair per bind. A ReflectionProbe renders all six faces inside it.
  target.onBeforeBindObservable.add(()=>{if(current)start=now();});
  target.onAfterUnbindObservable.add(()=>{
   if(current&&start!==undefined){
    const value=round(now()-start);
    current.targets[name]=(current.targets[name]||0)+value;
    if(name==='Cockpit sky')canvas.flightViewTrack?.sampleSky?.(start,value,target);
   }
   start=undefined;
  });
 }
 function targets(scene,sun,panel){
  watch(sun,'Aircraft sun');
  watch(panel,'Cockpit sky');
  for(const target of scene.customRenderTargets)watch(target);
 }
 function finish(draws,terrain){
  const end=now();
  current.cpu=round(end-current.at);
  current.draws=draws;
  current.terrain=terrain;
  current.pipelines=(Number(data.pipelinesSync)||0)-initialPipelines;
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
   data.flightPasses=JSON.stringify({frames,mean,peaks,last:current});
  }
  previous=current;
  current=null;
 }
 data.flightPassStalls='[]';
 return {begin,mark,measure,targets,finish};
}
