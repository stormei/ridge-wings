import assert from 'node:assert/strict';
import test from 'node:test';
import {analyze,trend} from '../scripts/m6-endurance.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};

// A synthetic 50 Hz clock exercises an exact one-hour boundary without
// shortening the production acceptance gate.
function fixture(legs=2){
 const base={
  renderer:'webgpu',
  heap:{usedSize:2**26,backingStorageSize:2**25},
  atlas:{created:7,released:0,liveAtlases:7,atlasBytes:170*2**20,
   peakAtlasBytes:170*2**20,partial:5,fallbacks:0},
  resources:{bindGroups:{createdSinceReset:3072}},
  stream:{loaded:202,decoded:192,closed:10,evictions:10,decodedBytes:48*2**20,
   failed:0,pending:0,active:0,loadingRings:0,blends:0,fallbackTiles:0,heightRequests:0,heightUpdates:0}
 };
 const initial={heap:base.heap,workers:Array(4).fill(base.heap),storage:{usage:2**27}};
 const final={...base,...initial,atlas:{...base.atlas,partial:6},
  stream:{...base.stream,loaded:203,evictions:11,closed:11},
  served:{photo:1000,height:241},rssKiB:{browser:256,renderer:512,GPU:128}};
 return {
  system:{revision:{name:'m6',sha:'a'.repeat(40),capture:false},profile:'standard',viewport:standard.viewport},
  weather:{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500},
  route:{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:3600000},
  errors:[],initial,final,
  results:Array.from({length:legs},(_,i)=>({
   ...base,resources:{...base.resources,frame:1800*(i+1)},leg:i%2,lap:Math.floor(i/2),hidden:false,maxWallGapMs:20,gaps:Array(1800).fill(20),
   elapsedMs:36000*(i+1),motionMs:36000*(i+1),wallMs:36000*(i+1)
  }))
 };
}

test('one uninterrupted hour with all three clocks and a drained final sample',()=>{
 const data=fixture(100);
 const result=analyze(data);
 assert.equal(result.status,'PASS');
 assert.equal(result.timing.frames,180000);
 assert.equal(result.timing.fps,50);
 assert.equal(result.quarters.length,4);
 data.results.at(-1).wallMs--;
 assert.throws(()=>analyze(data),/Incomplete hour/);
});

test('a trial and an interrupted or truncated run cannot qualify',()=>{
 const data=fixture();
 assert.throws(()=>analyze(data),/Incomplete hour/);
 data.route.minMotionMs=1;
 assert.equal(analyze(data,{partial:true}).status,'PARTIAL');
 assert.throws(()=>analyze(data));
 for(const edit of [
  row=>row.wallMs+=900000,
  row=>row.elapsedMs+=501,
  row=>row.motionMs++,
  row=>row.maxWallGapMs=1000,
  row=>row.hidden=true,
  row=>row.gaps[100]=1000,
  row=>row.gaps.pop(),
  row=>row.lap++,
  row=>row.resources.frame-=30,
  row=>delete row.wallMs
 ]){
  const changed=fixture();
  edit(changed.results[1]);
  assert.throws(()=>analyze(changed,{partial:true}),assert.AssertionError);
 }
});

test('activity in flight is legal, image leaks and uncompleted final work fail',()=>{
 const data=fixture();
 data.results[0].stream.active=1;
 assert.equal(analyze(data,{partial:true}).status,'PARTIAL');
 data.final.stream.active=1;
 assert.throws(()=>analyze(data,{partial:true}),/drain/);
 data.final.stream.active=0;
 data.final.stream.closed--;
 assert.throws(()=>analyze(data,{partial:true}),/closes/);
 data.results[0].stream.decodedBytes++;
 assert.throws(()=>analyze(data,{partial:true}),/cap/);
});

test('matched-phase trend removes constant cache offsets and excludes singleton bins',()=>{
 const returns=[10,21,12,23,200].map((heapMiB,i)=>({heapMiB,creations:[1,121,2,122,330][i],ms:i*900000}));
 assert.deepEqual(trend(returns,100),{width:100,samples:4,MiBPerMotionHour:4});
 assert.equal(trend(returns,1).MiBPerMotionHour,null);
});
