// Diagnostic only. Pair a browser rAF interval with the work submitted at
// its START. Delayed GPU timestamps have no originating frame ID here, so
// report them as a separate pass window, never as the cause of an interval.
const round=n=>Math.round(n*1000)/1000;
const budgetMs=1000/60;
const roles=['water','filter','reflection','cabin','shadow'];
const fields=['raf','endRaf','cpuMs','renderMs','draws','pipelines','publishedTiles','uploadBytes','admissions','roles'];
const width=fields.length;

function distribution(samples){
 if(!samples.length)return null;
 samples.sort((a,b)=>a-b);
 const q=f=>round(samples[Math.ceil(samples.length*f)-1]);
 return {samples:samples.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
}

// Covers all three 63-second legs of the endurance harness at 60 Hz.
// Keep only numeric interval data plus a bounded tail of slow CPU stage
// records. Neither the draw lists nor render target objects are retained.
export function createStallTrace(canvas,now,capacity=16384,detailLimit=512){
 const {dataset}=canvas;
 const table=new Float64Array(width*capacity),details=[];
 let size=0,dropped=0,misses=0,previous,entry,submitted,end,scheduled=0;
 let active=false,disposed=false,lastAtlas,lastStream,bytes=0,loaded=0,pipelines=0;
 function counters(){
  const atlas=dataset.terrainAtlas,stream=dataset.terrainStream;
  if(atlas!==lastAtlas){
   lastAtlas=atlas;
   const state=atlas&&JSON.parse(atlas);
   bytes=state?.externalBytes??state?.uploadedBytes??0;
  }
  if(stream!==lastStream){
   lastStream=stream;
   loaded=stream?JSON.parse(stream).loaded:0;
  }
  pipelines=Number(dataset.pipelinesSync)||0;
 }
 function schedule(role){
  const index=roles.indexOf(role);
  if(index!==-1)scheduled|=1<<index;
 }
 function callback(raf){
  if(disposed)return;
  const at=now();
  const oldBytes=bytes,oldLoaded=loaded,oldPipelines=pipelines;
  counters();
  if(active&&previous!==undefined&&raf>previous){
   if(size===capacity)dropped++;
   else{
    const cpu=submitted?end-entry:NaN;
    const sync=Math.max(0,pipelines-oldPipelines);
    const arrivals=Math.max(0,loaded-oldLoaded);
    const uploads=Math.max(0,bytes-oldBytes);
    const gap=raf-previous;
    let i=size++*width;
    table[i++]=previous;
    table[i++]=raf;
    table[i++]=cpu;
    table[i++]=submitted?.cpu??NaN;
    table[i++]=submitted?.draws??0;
    table[i++]=sync;
    table[i++]=arrivals;
    table[i++]=uploads;
    table[i++]=submitted?.terrain??0;
    table[i]=scheduled;
    if(gap>25){
     details[misses++%detailLimit]={raf:previous,endRaf:raf,gapMs:round(gap),
      frame:submitted?.frame??null,entryMs:entry,
      classification:cpu>budgetMs?'cpu-over-budget':'unresolved',
      cpuMs:submitted?round(cpu):null,preRenderMs:submitted?round(submitted.at-entry):null,
      renderMs:submitted?.cpu??null,draws:submitted?.draws??null,
      stages:submitted?.stages,targets:submitted?.targets,
      scheduled:roles.filter((_,index)=>scheduled&(1<<index)),
      pipelines:sync,publishedTiles:arrivals,uploadBytes:uploads,admissions:submitted?.terrain??0};
    }
   }
  }
  previous=raf;entry=at;submitted=null;scheduled=0;
 }
 function reset(firstRaf){
  if(disposed)return;
  active=true;size=dropped=misses=details.length=0;
  // Harness rAF can precede or follow animate() in the same browser turn.
  if(previous!==firstRaf||firstRaf===undefined){
   previous=undefined;submitted=null;scheduled=0;
   counters();
  }
  canvas.flightGpu?.reset();
 }
 function snapshot(lastRaf=previous){
  const cpu=[],render=[],gaps=[],draws=[];
  const groups={};
  let missed=0,unresolved=0;
  function event(key,value,slow){
   const group=groups[key]??={intervals:0,missed:0,total:0};
   if(value>0){
    group.intervals++;
    group.total+=value;
    if(slow)group.missed++;
   }
  }
  for(let i=0;i<size*width&&table[i+1]<=lastRaf;i+=width){
   const gap=table[i+1]-table[i],slow=gap>25;
   gaps.push(gap);
   const duration=table[i+2],over=duration>budgetMs;
   if(slow){missed++;if(!over)unresolved++;}
   if(Number.isFinite(duration)){
    cpu.push(duration);render.push(table[i+3]);draws.push(table[i+4]);
   }
   event('cpuOverBudget',over?1:0,slow);
   for(let j=5;j<9;j++)event(fields[j],table[i+j],slow);
   for(let j=0;j<roles.length;j++)event(roles[j],(table[i+9]>>j)&1,slow);
  }
  const rows=details.filter(row=>row.endRaf<=lastRaf).sort((a,b)=>a.raf-b.raf);
  return {frames:cpu.length,intervals:gaps.length,missed,unresolved,
   discarded:missed-rows.length,droppedIntervals:dropped,
   firstRaf:gaps.length?table[0]:null,lastRaf:gaps.length?table[(gaps.length-1)*width+1]:null,
   summary:{cpuMs:distribution(cpu),renderMs:distribution(render),gapMs:distribution(gaps),draws:distribution(draws),groups},
   rows:structuredClone(rows),gpu:canvas.flightGpu?.snapshot()??null};
 }
 const api=canvas.stallTrace={reset,snapshot};
 return {callback,schedule,submitted(frame,at){submitted=frame;end=at;},dispose(){
  disposed=true;active=false;submitted=null;details.length=size=0;
  if(canvas.stallTrace===api)delete canvas.stallTrace;
 }};
}
