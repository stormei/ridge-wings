import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFlightRecorder,flightStats,replaySample,replayRange,thermalCoreOffset,captureReplayTerrain} from '../src/flight/flight-recording.js';
const sample={x:0,y:100,z:0,ground:20,speed:50,vs:2,lift:3,thermal:3,ridge:0,windEast:1,windNorth:2,psi:0};
test('sampling is bounded, simulation timed, and inactive after finishing',()=>{
 const recorder=createFlightRecorder({interval:.5,maxSamples:5});recorder.start({location:'bjorli'});let reads=0;for(let i=0;i<240;i++)recorder.step(1/120,()=>{reads++;return sample;});assert.ok(reads<=5);const flight=recorder.finish();assert.ok(flight.samples.length>=4);assert.equal(recorder.active,false);recorder.step(1,()=>{throw Error('should not read');});assert.equal(recorder.finish(),null);
});
test('stats and replay use actual position and recorded air',()=>{
 const samples=[{t:0,...sample},{t:10,...sample,x:100,y:120}];const stats=flightStats(samples);assert.equal(stats.distance,100);assert.equal(stats.gain,20);assert.equal(stats.averageClimb,2);assert.equal(replaySample(samples,5).y,110);assert.equal(replaySample(samples,5).lift,3);assert.equal(replaySample(samples,-1).t,0);assert.equal(replaySample(samples,100).t,10);
});
test('restart isolates flights and caps long logs',()=>{
 const recorder=createFlightRecorder({interval:.5,maxSamples:5});recorder.start({location:'schanis'});for(let i=0;i<20;i++)recorder.step(.5,()=>sample);const f=recorder.finish();assert.equal(f.samples.length,5);assert.equal(f.samples[0].t,.5);assert.equal(f.samples.at(-1).t,10);recorder.start({location:'bjorli'});assert.equal(recorder.finish(),null);
});
test('heading interpolates across north without a full rotation',()=>{const s=replaySample([{t:0,...sample,psi:6.2},{t:10,...sample,psi:.1}],5);assert.ok(Math.abs(s.psi-2*Math.PI)<.02);});
test('turn paths clip at the end times and interpolate the moving core and air lift',()=>{
 const samples=[{...sample,t:0,coreX:100,coreZ:-20,lift:-1},{...sample,t:1,coreX:110,coreZ:-25,lift:1},{...sample,t:2,coreX:120,coreZ:-30,lift:3}];
 const turn=replayRange(samples,.5,1.5);
 assert.deepEqual(turn.map(s=>[s.t,s.coreX,s.coreZ,s.lift]),[[.5,105,-22.5,0],[1,110,-25,1],[1.5,115,-27.5,2]]);
 assert.deepEqual(replayRange(samples,-5,10).map(s=>s.t),[0,1,2]);
 assert.equal(replaySample([{...sample,t:0},{...sample,t:1}],.5).coreX,undefined);
});
test('core alignment removes per-sample drift while preserving actual horizontal offsets',()=>{
 const previous={...sample,x:170,z:-30,coreX:100,coreZ:-50};
 const latest={...sample,x:370,z:130,coreX:300,coreZ:110};
 assert.deepEqual(thermalCoreOffset(previous),{east:70,north:-20});
 assert.deepEqual(thermalCoreOffset(latest),thermalCoreOffset(previous));
 assert.deepEqual(thermalCoreOffset({...latest,x:335}),{east:35,north:-20});
 assert.equal(thermalCoreOffset(sample),null);
});
test('terrain snapshot bounds the track with margin, grid uses north-to-south order',()=>{const t=captureReplayTerrain([{...sample},{...sample,x:100,z:200}],(x,z)=>x+z,3);assert.equal(t.heights.length,9);assert.equal(t.heights[0],-2400);assert.equal(t.heights.at(-1),2700);});
