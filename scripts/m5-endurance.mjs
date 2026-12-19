// Validate the timed motion and idle checkpoints separately. The trace
// includes setup and collection frames, so it is unsuitable for FPS.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import standard from '../benchmarks/regional.json' with {type:'json'};
import config from '../benchmarks/foundation.json' with {type:'json'};
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const dir=process.argv[2],partial=process.argv.includes('--partial');
assert.ok(dir,'Supply a regional --hour output directory');
const {system,weather,route,results,errors}=JSON.parse(readFileSync(join(dir,'results.json')));
assert.deepEqual(errors,[]);
assert.equal(system.profile,'standard');
assert.equal(system.revision.name,'m5');
assert.match(system.revision.sha,/^[a-f0-9]{40}$/);
assert.deepEqual(system.viewport,standard.viewport);
assert.deepEqual(weather,{...config.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500});
assert.deepEqual(route,{...standard,framesPerLeg:1800,laps:null,settleMs:1500,minMotionMs:3600000});
assert.ok(results.length);
let elapsed=0;
const blocks=[],frames=[],MiB=1048576;
for(const [i,row] of results.entries()){
 const {lap,leg,gaps,stream,workers,atlas,served}=row;
 assert.equal(lap,Math.floor(i/2));
 assert.equal(leg,i%2);
 if(!leg)assert.ok(elapsed<route.minMotionMs);
 assert.ok(Math.abs(gaps.length-route.framesPerLeg)<=1);
 for(const gap of gaps){
  assert.ok(Number.isFinite(gap)&&gap>0);
  const frame={gap};
  frames.push(frame);
  (blocks[Math.floor(elapsed/900000)]??=[]).push(frame);
  elapsed+=gap;
 }
 assert.ok(Math.abs(elapsed-row.motionMs)<.01);
 assert.ok(row.elapsedMs>=elapsed);
 assert.ok(served.photo>0&&served.height>0);
 for(const key of ['pending','active','failed','loadingRings','blends','fallbackTiles','heightRequests','heightUpdates'])
  assert.equal(stream[key],0,key+' at leg '+i);
 assert.ok(stream.decodedBytes<=48*MiB);
 assert.equal(stream.evictions,stream.closed);
 assert.equal(stream.loaded-stream.closed,stream.decoded);
 assert.equal(atlas.liveAtlases,7);
 assert.equal(atlas.peakAtlasBytes,170*MiB);
 assert.equal(atlas.fallbacks,0);
 assert.equal(workers.length,4);
}
if(!partial){
 assert.equal(results.length%2,0);
 assert.ok(elapsed>=route.minMotionMs,'Incomplete hour');
}
const last=results.at(-1);
assert.ok(last.stream.evictions>results[0].stream.evictions);
assert.ok(last.atlas.partial>results[0].atlas.partial);
console.log(partial?'PARTIAL':'COMPLETE',system,results.length,'legs',elapsed/1000,'seconds',
 'closures',last.stream.closed,'partial uploads',last.atlas.partial,'budget',last.budget);
console.table([...blocks,frames].map((window,i)=>{
 const {fps,low1,p95,p99,stalls}=summarizeFrames(window);
 const sorted=window.map(f=>f.gap).sort((a,b)=>a-b);
 return {minute:i===blocks.length?'all':15*i,frames:window.length,fps,low1,
  median:sorted[Math.floor(sorted.length/2)],p95,p99,max:sorted.at(-1),stalls};
}));
const returns=results.filter(r=>r.leg);
const measures={
 main:r=>r.heap.usedSize,backing:r=>r.heap.backingStorageSize,
 workers:r=>r.workers.reduce((n,w)=>n+w.usedSize,0),
 workerBacking:r=>r.workers.reduce((n,w)=>n+w.backingStorageSize,0),
 storage:r=>r.storage.usage,renderer:r=>r.rssKiB.renderer*1024,
 gpuProcess:r=>r.rssKiB.GPU*1024,browser:r=>r.rssKiB.browser*1024
};
console.table(Object.entries(measures).map(([metric,get])=>{
 const values=returns.map(r=>get(r)/MiB);
 assert.ok(values.every(x=>Number.isFinite(x)&&x>0));
 return {metric,first:values[0],at15:values[returns.findIndex(r=>r.motionMs>=900000)],
  last:values.at(-1),peakReturn:Math.max(...values),peakAll:Math.max(...results.map(get))/MiB};
}));
console.log('Bind groups',last.resources.bindGroups);

// Compare returns at similar points in the cache reset cycle. Remove the
// mean within each bin before fitting a common slope against motion hours.
const phases=Map.groupBy(returns,r=>Math.floor(r.resources.bindGroups.createdSinceReset/100));
let xx=0,xy=0,samples=0;
for(const group of phases.values()){
 if(group.length<2)continue;
 const mean=get=>group.reduce((n,r)=>n+get(r),0)/group.length;
 const time=mean(r=>r.motionMs),heap=mean(measures.main);
 for(const row of group){
  const dt=(row.motionMs-time)/3600000;
  xx+=dt*dt;
  xy+=dt*(row.heap.usedSize-heap)/MiB;
  samples++;
 }
}
if(xx)console.log('Within-phase main heap MiB per motion hour',xy/xx,'from',samples,'returns');
const intervals=results.map((row,i)=>row.elapsedMs-(results[i-1]?.elapsedMs??0));
console.log('Runner seconds',last.elapsedMs/1000,'legs over 42s',intervals.filter(ms=>ms>42000).length,
 'longest leg seconds',Math.max(...intervals)/1000);
