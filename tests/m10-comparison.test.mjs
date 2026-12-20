import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,powerSummary} from '../scripts/m10-comparison.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};

function fixture(name,start,legs=10){
 const heap={usedSize:4000,backingStorageSize:2000};
 const initial={heap,workers:Array(4).fill(heap),storage:{usage:500}};
 const row={
  renderer:'webgpu',heap,
  atlas:{created:7,released:0,liveAtlases:7,atlasBytes:170*2**20,peakAtlasBytes:170*2**20,
   full:1,partial:5,hidden:0,uploadedBytes:1234,fallbacks:0},
  resources:{bindGroups:{createdSinceReset:43,resets:1}},
  stream:{loaded:12,decoded:2,closed:10,evictions:10,decodedBytes:3000,
   failed:0,pending:0,active:0,loadingRings:0,blends:0,fallbackTiles:0,heightRequests:0,heightUpdates:0}
 };
 const final={...row,...initial,atlas:{...row.atlas,partial:6},stream:{...row.stream,loaded:13,evictions:11,closed:11},
  served:{photo:1000,height:241},rssKiB:{browser:256,renderer:512,GPU:128}};
 const results=Array.from({length:legs},(_,i)=>({
  ...row,leg:i%2,lap:Math.floor(i/2),hidden:false,maxWallGapMs:200,gaps:Array(1800).fill(200),
  resources:{...row.resources,meshesRemoved:5*i,frame:1800*(i+1)},
  elapsedMs:360000*(i+1),motionMs:360000*(i+1),wallMs:360000*(i+1)
 }));
 const sha=name==='m8'?'52790512b6f8a30c1e54de723ee34ff6ef5b3f97':'051ea82eca8bb768e80239ca451106212f1136a0';
 return {
  system:{cpu:'M5',browser:'Chrome',memory:2**34,revision:{name,sha,capture:false},profile:'standard',viewport:standard.viewport},
  weather:{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500},
  route:{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:3600000},
  errors:[],initial,final,results,
  power:[0,...results.map(r=>r.wallMs),360000*legs+2000].map(ms=>({at:start+ms,lid:'open',source:'ac',thermal:'nominal'}))
 };
}

test('equal distance stops at the shorter run and excludes overrun from quarters',()=>{
 const a=fixture('m9',100),b=fixture('m8',5000000,12);
 b.power[1].thermal='fair';
 const {legs,rows}=compare([a,b]);
 assert.equal(legs,10);
 assert.equal(rows[1].full.timing.frames,21600);
 assert.equal(rows[1].firstHour.length,4);
 assert.equal(rows[1].fpsDriftPercent,0);
 assert.equal(rows[1].matched.frames,18000);
 assert.equal(rows[1].matched.phases.removals,45);
 assert.equal(rows[1].power.thermal.fair,1);
 assert.equal(rows[1].power.changes.length,2);
});

test('missing or misaligned power, battery and lid changes fail closed',()=>{
 for(const edit of [
  p=>p.pop(),p=>p[3].source='battery',p=>p[5].lid='unknown',p=>p[2].lid='closed',
  p=>p[3].at+=5001,p=>p.at(-1).at=1,p=>p[2].thermal='unrecognized'
 ]){
  const run=fixture('m8',1);
  edit(run.power);
  assert.throws(()=>powerSummary(run));
 }
 const run=fixture('m8',100);
 run.power[0].thermal='unknown';
 assert.equal(powerSummary(run).thermal.unknown,1);
});

test('reject overrides, traces, insufficient separation, bad system and revision',()=>{
 for(const edit of [
  b=>b.system.airfieldRetention='off',b=>b.system.revision.trace=true,
  b=>b.system.revision.sha='a'.repeat(40),b=>b.system.cpu='other',
  b=>b.power.forEach(s=>s.at-=1300000)
 ]){
  const b=fixture('m8',5000000);
  edit(b);
  assert.throws(()=>compare([fixture('m9',1),b]));
 }
});
