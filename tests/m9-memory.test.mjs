import assert from 'node:assert/strict';
import test from 'node:test';
import {retention,sensitivity} from '../scripts/m9-memory.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};

test('phase matching separates known linear growth from a large cache offset',()=>{
 const rows=Array.from({length:9},(_,i)=>({ms:i*450000,creations:300*(i%2),heap:2*i+50*(i%2)}));
 const r=sensitivity(rows,'heap',100);
 assert.equal(r.samples,9);
 assert.equal(r.MiBPerMotionHour,16);
 assert.equal(r.medianLongPairRate,16);
 assert.equal(r.longPairs,9);
 assert.ok(r.omitQuarterRates.every(v=>Math.abs(v-16)<1e-10));
});

test('unmatched phases and short matches have no long-pair estimate',()=>{
 const rows=[1,1,2,3].map((creations,i)=>({creations,ms:i*900000,heap:i}));
 const r=sensitivity(rows,'heap',1);
 assert.equal(r.samples,2);
 assert.equal(r.medianLongPairRate,null);
 assert.equal(r.omitQuarterRates[0],null);
 assert.equal(r.omitQuarterRates[1],null);
 rows[0].creations=4;
 assert.equal(sensitivity(rows,'heap',1).MiBPerMotionHour,null);
});

function paused(){
 const MiB=2**20;
 return {
  system:{revision:{name:'m8',sha:'1'.repeat(40),capture:false},profile:'standard',viewport:standard.viewport},
  weather:{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500},errors:[],
  route:{...standard,framesPerLeg:120,laps:6,settleMs:1500},
  results:Array.from({length:12},(_,i)=>({
   lap:Math.floor(i/2),leg:i%2,gaps:Array(120).fill(20),elapsedMs:(i+1)*4200,
   heap:{usedSize:(10+i)*MiB,backingStorageSize:30*MiB},
   workers:Array(4).fill({usedSize:MiB,backingStorageSize:2*MiB}),storage:{usage:90*MiB},
   served:{photo:20,height:30},resources:{bindGroups:{createdSinceReset:300}},
   atlas:{created:7,released:0,liveAtlases:7,atlasBytes:170*MiB,peakAtlasBytes:170*MiB,partial:1,fallbacks:0},
   stream:{loaded:10,decoded:6,closed:4,evictions:4,decodedBytes:2*MiB,
    failed:0,pending:0,active:0,loadingRings:0,blends:0,fallbackTiles:0,heightRequests:0,heightUpdates:0}
  }))
 };
}

test('paused mode measures only returns and uses moving time for rates',()=>{
 const r=retention(paused());
 assert.equal(r.mode,'post-GC');
 assert.equal(r.returnSpanMs,24000);
 assert.deepEqual(r.endpointsMiB.heap,{start:11,end:21,delta:10});
 assert.equal(r.endpointsMiB.workerHeap.end,4);
 assert.equal(r.endpointsMiB.workerBacking.end,8);
 assert.equal(r.endpointsMiB.originStorage.end,90);
 assert.ok(Math.abs(r.ratesMiBPerMotionHour.heap[0].MiBPerMotionHour-1500)<1e-8);
});

test('incomplete and nonstandard post-collection data are rejected',()=>{
 for(const change of [
  d=>d.results.pop(),
  d=>d.results.splice(10),
  d=>d.results[1].workers.pop(),
  d=>d.results[5].storage.usage=0,
  d=>d.results[5].stream.active++,
  d=>d.route.turn=[0,0,0]
 ]){
  const d=paused();
  change(d);
  assert.throws(()=>retention(d),assert.AssertionError);
 }
});

test('twenty-minute M9 diagnostic requires all requested motion and a completed return',()=>{
 const d=paused();
 d.system.revision.name='m9';
 d.route={...standard,framesPerLeg:1800,laps:null,settleMs:1500,minMotionMs:1200000};
 d.results=Array.from({length:40},(_,i)=>({...d.results[i%2],
  lap:Math.floor(i/2),elapsedMs:(i+1)*32000,gaps:Array(1800).fill(16.7)}));
 assert.equal(retention(d).trips,20);
 d.results.splice(38);
 assert.throws(()=>retention(d),/Incomplete paused run/);
});

test('continuous mode keeps live observations separate from collected endpoints',()=>{
 const d=paused();
 d.system.revision.name='m9';
 d.route={...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:3600000};
 d.initial=d.results[0];
 d.final={...d.results[1],renderer:'webgpu',rssKiB:{renderer:1000,browser:1000,GPU:1000},
  stream:{...d.results[1].stream,loaded:11,evictions:5,closed:5},atlas:{...d.results[1].atlas,partial:2}};
 d.results=Array.from({length:100},(_,i)=>({
  ...d.results[0],workers:undefined,storage:undefined,renderer:'webgpu',
  resources:{...d.results[0].resources,frame:1800*(i+1)},
  lap:Math.floor(i/2),leg:i%2,hidden:false,maxWallGapMs:20,
  elapsedMs:(i+1)*36000,wallMs:(i+1)*36000,motionMs:(i+1)*36000,gaps:Array(1800).fill(20)
 }));
 const r=retention(d);
 assert.equal(r.endpointsMiB.heap.delta,1);
 assert.equal(r.ratesMiBPerMotionHour.heap[0].MiBPerMotionHour,0);
 assert.equal(r.ratesMiBPerMotionHour.workerHeap,undefined);
});
