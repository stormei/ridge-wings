// Independent acceptance of the continuous camera replay. Historical runs
// with collection pauses can be described but cannot pass this clock gate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const MiB=2**20,hour=3600000;
const positive=x=>Number.isFinite(x)&&x>0;
const count=x=>Number.isSafeInteger(x)&&x>=0;

// Fixed effects by cache phase. Compare only samples at the runway, and
// include a sensitivity check because arbitrary bin boundaries can matter.
export function trend(returns,width){
 const bins=Map.groupBy(returns,r=>Math.floor(r.creations/width));
 let samples=0,xx=0,xy=0;
 for(const rows of bins.values()){
  if(rows.length<2)continue;
  const average=k=>rows.reduce((n,r)=>n+r[k],0)/rows.length;
  const time=average('ms'),heap=average('heapMiB');
  for(const r of rows){
   const dt=(r.ms-time)/hour;
   xx+=dt*dt;
   xy+=dt*(r.heapMiB-heap);
   samples++;
  }
 }
 return {width,samples,MiBPerMotionHour:xx?xy/xx:null};
}

function residency({stream:s,atlas:a,heap,resources},idle){
 assert.ok(positive(heap.usedSize)&&positive(heap.backingStorageSize));
 assert.ok(count(resources.bindGroups.createdSinceReset));
 assert.ok(count(s.decodedBytes)&&s.decodedBytes<=48*MiB,'Decoded image cap');
 assert.equal(s.failed,0);
 assert.equal(a.liveAtlases,7);
 assert.equal(a.created-a.released,7);
 assert.equal(a.atlasBytes,170*MiB);
 assert.equal(a.peakAtlasBytes,a.atlasBytes);
 assert.equal(a.fallbacks,0);
 if(!idle)return;
 for(const key of ['pending','active','loadingRings','blends','fallbackTiles','heightRequests','heightUpdates'])
  assert.equal(s[key],0,'Terrain did not drain: '+key);
 assert.equal(s.evictions,s.closed,'Evictions without closes');
 assert.equal(s.loaded-s.closed,s.decoded);
}

function timing(gaps){
 const {fps,low1,p95,p99,stalls}=summarizeFrames(gaps.map(gap=>({gap})));
 return {frames:gaps.length,fps,low1,p95,p99,stalls,max:gaps.reduce((a,b)=>Math.max(a,b))};
}

export function analyze(data,{partial=false,diagnostic=false}={}){
 const {system,weather,route,results,errors,initial,final}=data;
 assert.ok(!system.revision.trace,'Exclude latency traces');
 const {name,sha,capture}=system.revision;
 assert.deepEqual(errors,[]);
 assert.equal(system.profile,'standard');
 assert.match(sha,/^[0-9a-f]{40}$/);
 assert.deepEqual(system.viewport,standard.viewport);
 assert.deepEqual(weather,{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500});
 assert.ok(results.length,'No completed legs');
 if(!diagnostic){
  assert.match(name,/^m(?:[56789]|10)$/);
  assert.equal(capture,false);
  const minMotionMs=partial&&route.minMotionMs===1?1:hour;
  assert.deepEqual(route,{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs});
 }else{
  assert.match(name,/^m(?:[456789]|10)$/);
  assert.equal(route.settleMs,1500);
  assert.ok(results[0].served.photo>0&&results[0].served.height>0);
 }

 let ms=0,elapsed=0,wall=0,maxWallGapMs=0,maxClockSkewMs=0,maxResidualMs=0;
 const returns=[],gaps=[],windows=[];
 for(const [i,row] of results.entries()){
  assert.equal(row.lap,Math.floor(i/2));
  assert.equal(row.leg,i%2);
  assert.ok(Math.abs(row.gaps.length-route.framesPerLeg)<=(diagnostic?1:0));
  const prior=ms;
  for(const gap of row.gaps){
   assert.ok(positive(gap),'Invalid RAF interval');
   if(!diagnostic)assert.ok(gap<1000,'RAF interruption at leg '+i);
   gaps.push(gap);
   (windows[Math.floor(ms/900000)]??=[]).push(gap);
   ms+=gap;
  }
  assert.ok(positive(row.elapsedMs-elapsed),'Nonmonotonic elapsed clock');
  const residual=row.elapsedMs-elapsed-(ms-prior);
  maxResidualMs=Math.max(maxResidualMs,Math.abs(residual));
  if(!diagnostic){
   assert.equal(row.renderer,'webgpu');
   assert.ok(count(row.resources.frame)&&row.resources.frame>=route.framesPerLeg);
   if(i)assert.equal(row.resources.frame-results[i-1].resources.frame,route.framesPerLeg,
    'Renderer checkpoints did not advance by a complete leg');
   assert.equal(row.hidden,false);
   assert.ok(positive(row.maxWallGapMs)&&row.maxWallGapMs<1000,'Wall interruption at leg '+i);
   assert.ok(positive(row.wallMs-wall),'Nonmonotonic wall clock');
   assert.ok(Math.abs(row.motionMs-ms)<.01,'Reported motion mismatch');
   maxWallGapMs=Math.max(maxWallGapMs,row.maxWallGapMs);
   maxClockSkewMs=Math.max(maxClockSkewMs,Math.abs(row.wallMs-row.elapsedMs),
    Math.abs(row.wallMs-wall-(row.elapsedMs-elapsed)),Math.abs(row.elapsedMs-ms),
    Math.abs(residual),Math.abs(row.wallMs-ms));
   assert.ok(maxClockSkewMs<=500,'Diverging clocks at leg '+i);
   wall=row.wallMs;
  }
  elapsed=row.elapsedMs;
  residency(row,diagnostic);
  if(row.leg)returns.push({ms,heapMiB:row.heap.usedSize/MiB,
   backingMiB:row.heap.backingStorageSize/MiB,creations:row.resources.bindGroups.createdSinceReset});
 }

 if(!diagnostic&&(!partial||final)){
  assert.equal(results.length%2,0,'Incomplete return');
  if(!partial)assert.ok(Math.min(ms,wall,elapsed)>=hour,'Incomplete hour');
  assert.ok(final,'Missing drained measurement');
  residency(final,true);
  assert.equal(final.renderer,'webgpu');
  assert.ok(final.served.photo>0&&final.served.height>0);
  for(const sample of [initial,final]){
   assert.ok(positive(sample.heap.usedSize)&&positive(sample.heap.backingStorageSize));
   assert.equal(sample.workers.length,4);
   assert.ok(sample.workers.every(w=>positive(w.usedSize)&&positive(w.backingStorageSize)));
   assert.ok(positive(sample.storage.usage));
  }
  for(const p of ['renderer','browser','GPU'])assert.ok(positive(final.rssKiB[p]));
  assert.ok(final.stream.evictions>results[0].stream.evictions);
  assert.ok(final.atlas.partial>results[0].atlas.partial);
 }
 const last=final??results.at(-1);
 const describe=r=>({heapMiB:r.heap.usedSize/MiB,backingMiB:r.heap.backingStorageSize/MiB,
  workersMiB:r.workers.reduce((n,w)=>n+w.usedSize,0)/MiB,
  workerBackingMiB:r.workers.reduce((n,w)=>n+w.backingStorageSize,0)/MiB,storageMiB:r.storage.usage/MiB});
 return {status:diagnostic?'PAUSED DIAGNOSTIC':partial?'PARTIAL':'PASS',system,
  legs:results.length,motionMs:ms,elapsedMs:elapsed,maxResidualMs,
  ...(!diagnostic&&{wallMs:wall,maxWallGapMs,maxClockSkewMs}),
  timing:timing(gaps),quarters:windows.map(timing),
  sampling:diagnostic?'post-GC':'live, without forced GC',
  firstReturn:returns[0],lastReturn:returns.at(-1),
  trends:[100,500].map(width=>trend(returns,width)),
  closures:last.stream.closed,partialUploads:last.atlas.partial,bindGroups:last.resources.bindGroups,
  ...(initial&&{initialPostGC:describe(initial)}),
  ...(final&&{finalPostGC:describe(final),rssKiB:final.rssKiB})};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {values,positionals}=parseArgs({allowPositionals:true,
  options:{partial:{type:'boolean'},diagnostic:{type:'boolean'},baseline:{type:'string'}}});
 assert.equal(positionals.length,1,'Supply a regional output directory');
 const load=dir=>JSON.parse(readFileSync(resolve(dir,'results.json')));
 const current=load(positionals[0]);
 const candidate=analyze(current,values);
 const prior=values.baseline&&load(values.baseline);
 const baseline=prior&&analyze(prior,{diagnostic:prior.route.settleMs!==0});
 if(baseline)for(const key of ['cpu','browser','memory'])assert.equal(candidate.system[key],baseline.system[key]);
 // Finishing a round trip after the hour can give different distances.
 // Compare the shared route prefix at the last common turn, before drain.
 let matched;
 if(candidate.status==='PASS'&&baseline?.status==='PASS'){
  const legs=Math.min(candidate.legs,baseline.legs);
  const prefix=run=>{
   const rows=run.results.slice(0,legs),gaps=rows.flatMap(r=>r.gaps);
   const {full,partial,hidden,uploadedBytes}=rows.at(-1).atlas;
   return {...timing(gaps),over20:gaps.filter(g=>g>20).length,full,partial,hidden,uploadedBytes};
  };
  matched={legs,candidate:prefix(current),baseline:prefix(prior)};
 }
 console.log(JSON.stringify({candidate,baseline,matched},null,2));
}
