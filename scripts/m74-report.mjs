import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';
import plan from '../benchmarks/m74.json' with {type:'json'};

const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const range=a=>[Math.min(...a),Math.max(...a)];
const round=(k,v)=>typeof v==='number'?Number(v.toFixed(3)):v;
export function phaseReport({rows,samples,mode,queue},phase){
 const dt=rows.filter(r=>r[0]===phase).map(r=>r[1]);
 assert.ok(dt.length>5,phase);
 const {fps,p95,p99,low1}=summarizeFrames(dt.map(gap=>({gap,cpu:0,render:0})));
 const result={n:dt.length,seconds:mean(dt)*dt.length/1000,fps,p95,p99,low1,max:Math.max(...dt),
  missed:dt.filter(t=>t>20).length,long:dt.filter(t=>t>50).length};
 if(mode==='queue'){
  const ticks=new Map(),reflections=new Set();
  for(const row of queue){
   if(row.phase!==phase)continue;
   assert.ok(Number.isFinite(row.ms)&&row.ms>=0,'Unresolved GPU timestamp');
   if(row.labels?.some(l=>l.includes('ENLB lake reflection')))reflections.add(row.tick);
   ticks.set(row.tick,(ticks.get(row.tick)??0)+row.ms);
  }
  const values=[...ticks.values()].sort((a,b)=>a-b);
  assert.ok(values.length&&values.at(-1)>0,'No GPU timestamps for '+phase);
  result.queue={n:values.length,mean:mean(values),median:values[Math.ceil(values.length/2)-1],
   p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1),overBudget:values.filter(v=>v>1000/60).length};
  if(reflections.size){
   result.mirrorComparison=[true,false].map(enabled=>{
    const spans=[...ticks].filter(([tick])=>reflections.has(tick)===enabled).map(([,ms])=>ms);
    return {enabled,n:spans.length,mean:spans.length?mean(spans):null,overBudget:spans.filter(v=>v>1000/60).length};
   });
  }
 }
 const group=samples.filter(s=>s.phase===phase);
 if(group.length<2)return result;
 const first=group[0],last=group.at(-1);
 result.scale=[...new Set(group.map(s=>s.renderScale))];
 result.cloud=[...new Set(group.map(s=>s.cloudResolution))];
 // Non-overlapping 120-frame summaries. Drop the first window crossing
 // the phase boundary, then de-duplicate half-second polls.
 const windows=new Map();
 for(const s of group){
  if(!s.flightPerformance)continue;
  const key=JSON.stringify(s.flightPerformance);
  if(!windows.has(key))windows.set(key,s);
 }
 const perf=[...windows.values()].filter(s=>s.renderedFrames-first.renderedFrames>=120).map(s=>s.flightPerformance);
 if(perf.length){
  result.windows=perf.length;
  result.cpu=mean(perf.map(s=>s.cpu));
  result.render=mean(perf.map(s=>s.render));
  result.physics=mean(perf.map(s=>s.stages['physics + weather']??0));
 }
 const a=first.flightPasses,b=last.flightPasses;
 if(b?.frames>a?.frames){
  // The producer reports cumulative rounded means every 60 frames.
  result.stages={};
  for(const k of ['transforms','syncObjects','listsAndEviction','sceneRender','sceneryShadows']){
   if(k in b.mean&&k in a.mean)result.stages[k]=(b.mean[k]*b.frames-a.mean[k]*a.frames)/(b.frames-a.frames);
  }
  result.draws=mean([...new Map(group.map(s=>[s.flightPasses.frames,s.flightPasses.last.draws])).values()]);
  if(mode==='gpu'){
   result.targets={};
   for(const [name,count] of Object.entries(b.gpuSamples)){
    const fresh=count-(a.gpuSamples[name]??0);
    if(fresh>0)result.targets[name]={fresh,lastRollingMedian:b.gpuMedianMs[name]};
   }
  }
 }
 if(mode==='timer'){
  const valid=group.filter(s=>s.flightGpuTiming==='available'&&s.flightGpuSamples>first.flightGpuSamples);
  result.timer={samples:last.flightGpuSamples-first.flightGpuSamples,
   smoothedRange:valid.length?range(valid.map(s=>s.flightGpuMs)):null};
 }
 if(mode==='memory'){
  const change=k=>last.uploads[k]-first.uploads[k];
  const frames=rows.filter(([name,,t])=>name===phase&&t>first.t&&t<=last.t).length;
  assert.ok(frames>0&&change('calls')>0,'Missing queue traffic');
  result.mirrorPasses=last.lakeMirror.passes-first.lakeMirror.passes;
  result.uploads={frames,writesPerFrame:change('calls')/frames,smallFraction:change('small')/change('calls'),
   KiBPerFrame:change('bytes')/1024/frames,submitsPerFrame:change('submits')/frames};
  result.textureMiB=range(group.map(s=>s.foundation.rgba8EstimateBytes/1048576));
 }
 return result;
}

export function report(dir){
 const read=name=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
 const flight=read('flight');
 assert.equal(flight.renderer,'webgpu');
 assert.ok(!flight.rows.some(r=>r[3]));
 assert.deepEqual(flight.errors,[]);
 const result={dir,mode:flight.mode,power:[flight.power,flight.endPower],result:flight.result,failures:flight.failures};
 for(const phase of plan.phases)result[phase]=phaseReport(flight,phase);
 // Separate the instructor reset and camera switch from sustained approach.
 const final=flight.rows.filter(r=>r[0]==='Final');
 const settled=final.filter(r=>r[2]-r[1]>=final[0][2]-final[0][1]+3000);
 result.afterThreeSeconds=phaseReport({rows:settled,samples:[]},'Final');
 if(flight.mode==='cpu'){
  const profile=read('main.cpuprofile'),hits=new Map();
  for(const {callFrame:{functionName:name},hitCount} of profile.nodes)
   hits.set(name,(hits.get(name)??0)+hitCount);
  result.samples=profile.samples.length;
  result.gcSamples=hits.get('(garbage collector)')??0;
  const parents=new Map();
  for(const n of profile.nodes)for(const child of n.children??[])parents.set(child,n);
  result.writesByCaller={};
  for(const n of profile.nodes){
   if(n.callFrame.functionName!=='writeBuffer'||!n.hitCount)continue;
   let caller=parents.get(n.id);
   while(caller&&['setRawData','setSubData'].includes(caller.callFrame.functionName))caller=parents.get(caller.id);
   const key=caller?.callFrame.functionName||'unknown';
   result.writesByCaller[key]=(result.writesByCaller[key]??0)+n.hitCount;
  }
  result.top=Object.fromEntries([...hits].sort((a,b)=>b[1]-a[1]).slice(0,25));
 }
 if(flight.mode==='memory'){
  const points=read('memory');
  assert.ok(points.every(p=>p.workers.length&&p.workers.every(w=>w.heap)),'Incomplete worker readings');
  assert.equal(points[1].label,'readyGC');
  assert.equal(points.at(-1).label,'postGC');
  result.memory={};
  for(const [key,get] of Object.entries({
   heap:p=>p.heap.usedSize/1048576,backing:p=>p.heap.backingStorageSize/1048576,
   workerHeap:p=>p.workers.reduce((v,w)=>v+w.heap.usedSize,0)/1048576,
   rendererRSS:p=>p.rss.renderer/1024,gpuRSS:p=>p.rss.GPU/1024,nodes:p=>p.dom.nodes
  })){
   const values=points.map(get);
   assert.ok(values.every(Number.isFinite),key);
   result.memory[key]={readyGC:values[1],peak:Math.max(...values),parked:values.at(-2),postGC:values.at(-1)};
  }
 }
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 assert.ok(process.argv.length>2,'Supply one or more M74 capture directories');
 console.log(JSON.stringify(process.argv.slice(2).map(report),round,2));
}
