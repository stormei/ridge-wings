// Diagnostic-only paired probes. The queue promise and the independent
// MessageChannel task use different scheduling paths on the same main thread.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {powerSummary} from './m10-comparison.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};

const duration=x=>Number.isFinite(x)&&x>=0;
function distribution(values){
 if(!values.length)return null;
 values.sort((a,b)=>a-b);
 const p=q=>values[Math.ceil(values.length*q)-1];
 return {count:values.length,median:p(.5),p95:p(.95),max:values.at(-1)};
}

// Sum union lengths so nested GC phases, draws and long tasks do not
// count time twice. Events are sorted by start time.
function overlap(events,start,end){
 let cursor=start,total=0;
 for(const {at,ms} of events){
  if(at>=end)break;
  const right=Math.min(end,at+ms);
  total+=Math.max(0,right-Math.max(cursor,at));
  cursor=Math.max(cursor,right);
 }
 return total;
}

export function windowStats(windows,events,pairs){
 const gaps=windows.flatMap(w=>w.gaps);
 const slow=events.filter(e=>e.type==='queue'&&windows.some(w=>e.at<w.end&&e.at+e.ms>w.start));
 const busy=events.filter(e=>['task','draw','gc'].includes(e.type)).sort((a,b)=>a.at-b.at);
 const reports={
  gaps:gaps.length,over20:gaps.filter(g=>g>20).length,over50:gaps.filter(g=>g>50).length,
  delayedTrips:windows.filter(w=>w.gaps.some(g=>g>20)).length,
  peakGap:Math.max(...gaps),peakSlowQueueTouchMs:distribution(slow.map(q=>q.ms))?.max??null,
  durationMs:windows.reduce((n,w)=>n+w.end-w.start,0),
  busyMs:windows.reduce((n,w)=>n+overlap(busy,w.start,w.end),0),
  slowQueueCoverageMs:windows.reduce((n,w)=>n+overlap(slow,w.start,w.end),0),
  paired:pairedStats(windows,pairs)
 };
 return reports;
}

function pairedStats(windows,pairs){
 if(!pairs)return null;
 const inside=at=>windows.some(w=>at>=w.start&&at<w.end);
 const sampled=pairs.filter(p=>inside(p.at));
 const complete=sampled.filter(p=>duration(p.queueMs)&&duration(p.dispatchMs));
 const delayed=complete.filter(p=>p.queueMs>=20);
 return {
  starts:sampled.length,incomplete:sampled.length-complete.length,
  queueMs:distribution(complete.map(p=>p.queueMs)),
  dispatchMs:distribution(complete.map(p=>p.dispatchMs)),
  queueMinusDispatchMs:distribution(complete.map(p=>p.queueMs-p.dispatchMs)),
  queueAtLeast20:delayed.length,
  bothAtLeast20:delayed.filter(p=>p.dispatchMs>=20).length,
  queueAtLeast20DispatchBelow20:delayed.filter(p=>p.dispatchMs<20).length
 };
}

export function analyzeQueue({system,results,weather,route,errors,final},trace){
 const {events,first,pairs}=trace;
 assert.deepEqual(errors,[]);
 assert.ok(system.revision.trace&&!system.revision.capture&&final?.renderer==='webgpu','Expected complete latency capture');
 assert.equal(system.profile,'standard');
 assert.deepEqual(system.viewport,standard.viewport);
 assert.deepEqual(weather,{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500});
 assert.deepEqual(route,{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:180000});
 assert.ok(trace.startMarker&&trace.dataLossOccurred===false&&trace.dropped===0&&trace.droppedGC===0,
  'Incomplete trace');
 assert.ok(trace.probes>0&&trace.failed===0&&duration(first)&&Array.isArray(events));
 let prior=-Infinity;
 for(const e of events){
  assert.ok(Number.isFinite(e.at)&&e.at>=prior&&duration(e.ms),'Invalid event ordering or duration');
  prior=e.at;
 }
 const slow=events.filter(e=>e.type==='queue');
 if(pairs){
  assert.equal(pairs.length,trace.probes);
  assert.equal(pairs.filter(p=>p.queueMs===undefined).length,trace.pending);
  for(const p of pairs)assert.ok(duration(p.at)&&(p.dispatchMs===undefined||duration(p.dispatchMs))&&
   (p.queueMs===undefined||duration(p.queueMs)),'Invalid paired timing');
  assert.deepEqual(pairs.filter(p=>p.queueMs>=20).map(p=>[p.at,p.queueMs]),slow.map(e=>[e.at,e.ms]));
 }
 const bins={before:[],approach:[],after:[]};
 let at=first,over20=0,over50=0;
 assert.ok(results.length>0&&results.length%2===0);
 for(const [i,r] of results.entries()){
  assert.equal(r.lap,Math.floor(i/2));
  assert.equal(r.leg,i%2);
  assert.ok(r.renderer==='webgpu'&&r.hidden===false&&r.maxWallGapMs<1000);
  assert.equal(r.gaps.length,1800);
  let start;
  for(const [index,gap] of r.gaps.entries()){
   assert.ok(duration(gap)&&gap>0&&gap<1000);
   if(gap>20)over20++;
   if(gap>50)over50++;
   if(r.leg&&index>=942&&index<960){
    if(index%6===0)start=at;
    if(index%6===5){
     const bin=index<948?'before':index<954?'approach':'after';
     bins[bin].push({start,end:at+gap,gaps:r.gaps.slice(index-5,index+1)});
    }
   }
   at+=gap;
  }
  assert.ok(Math.abs(at-first-r.motionMs)<.01,'Motion mismatch');
 }
 assert.ok(at-first>=route.minMotionMs&&Math.abs(at-trace.last)<.01,'Trace duration mismatch');
 assert.equal(trace.frames,results.length*1800);
 assert.equal(trace.over20,over20);
 assert.equal(trace.over50,over50);
 const summary=Object.fromEntries(Object.entries(bins).map(([name,list])=>[name,windowStats(list,events,pairs)]));
 return {revision:system.revision.name,sha:system.revision.sha,
  retention:system.airfieldRetention??'default',clusters:system.airfieldClusters??'default',
  trips:results.length/2,over20,over50,
  probes:trace.probes,pending:trace.pending,skipped:trace.skipped,
  ...summary,all:pairedStats([{start:first,end:at}],pairs)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dirs=process.argv.slice(2).map(dir=>realpathSync(dir));
 assert.ok(dirs.length&&new Set(dirs).size===dirs.length,'Supply distinct trace directories');
 let controls;
 const reports=dirs.map(dir=>{
  const read=name=>JSON.parse(readFileSync(resolve(dir,name+'.json')));
  const run=read('results'),trace=read('latency');
  const {cpu,memory,browser}=run.system;
  const settings={cpu,memory,browser,monitored:!!run.power,paired:Array.isArray(trace.pairs),legs:run.results.length};
  controls??=settings;
  assert.deepEqual(settings,controls,'Unmatched diagnostic runs');
  return {dir,power:run.power?powerSummary(run):null,...analyzeQueue(run,trace)};
 });
 console.log(JSON.stringify({controls,reports},null,2));
}
