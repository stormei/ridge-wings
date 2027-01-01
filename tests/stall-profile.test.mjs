import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightPassProfile} from '../src/rendering/babylon/flight-pass-profile.js';
import {createStallTrace} from '../src/rendering/babylon/stall-profile.js';

test('existing CPU profiler does not install the optional trace by default',()=>{
 const canvas={dataset:{}};
 const p=createFlightPassProfile(canvas,()=>0);
 assert.equal(canvas.stallTrace,undefined);
 assert.equal(p.callback,undefined);
});

test('rAF evidence refers to the preceding submission, separately from delayed GPU observations',()=>{
 let t=10,resets=0;
 const dataset={terrainAtlas:'{"uploadedBytes":800}',terrainStream:'{"loaded":2}',pipelinesSync:'1'};
 const gpu={timestamps:true,passes:{water:{medianMs:19}}};
 const canvas={dataset,flightGpu:{reset(){resets++;},snapshot:()=>gpu}};
 const p=createFlightPassProfile(canvas,()=>t,true);
 const target={name:'water',onBeforeBindObservable:{add(){}},onAfterUnbindObservable:{add(){}}};
 // Initial warmup interval must not appear, even when the harness resets
 // after the application's rAF with the same timestamp.
 p.callback(10);
 t=32;
 p.callback(30);
 t=36;
 p.begin(1);
 p.targets({customRenderTargets:[target],flightGraph:{role:()=> 'water'}});
 t=48;
 p.mark('syncObjects');
 dataset.terrainAtlas='{"uploadedBytes":1000}';
 dataset.terrainStream='{"loaded":7}';
 dataset.pipelinesSync='4';
 t=51;
 p.finish(17,1);
 canvas.stallTrace.reset(30);
 assert.equal(resets,1);
 t=68;
 p.callback(63.3);
 t=71;
 p.begin(2);t=74;p.finish(5,0);
 t=102;
 p.callback(96.7);
 // The observer may collect later. Exclude extra intervals after the end.
 t=137;
 p.callback(130);
 const s=canvas.stallTrace.snapshot(96.7);
 assert.deepEqual([s.firstRaf,s.lastRaf,s.frames,s.intervals,s.missed,s.unresolved],[30,96.7,2,2,2,1]);
 const [first,last]=s.rows;
 assert.equal(first.frame,1);
 assert.deepEqual(first.scheduled,['water']);
 assert.equal(first.cpuMs,19);
 assert.equal(first.preRenderMs,4);
 assert.equal(first.renderMs,15);
 assert.equal(first.stages.syncObjects,12);
 assert.equal(first.classification,'cpu-over-budget');
 assert.equal(first.uploadBytes,200);
 assert.equal(first.publishedTiles,5);
 assert.equal(first.pipelines,3);
 assert.equal(last.classification,'unresolved');
 assert.equal(last.pipelines,0);
 assert.equal(last.uploadBytes,0);
 assert.deepEqual(last.scheduled,[]);
 assert.equal(last.gpu,undefined);
 assert.equal(s.gpu,gpu);
 assert.deepEqual(s.summary.cpuMs,{samples:2,p50:6,p95:19,p99:19,max:19});
 assert.deepEqual(s.summary.groups.pipelines,{intervals:1,missed:1,total:3});
 assert.deepEqual(s.summary.groups.water,{intervals:1,missed:1,total:1});
 first.stages.syncObjects=987;
 assert.equal(canvas.stallTrace.snapshot().rows[0].stages.syncObjects,12);
 p.dispose();
 assert.equal(canvas.stallTrace,undefined);
});

test('reset before the application callback, missed submissions and exact gaps',()=>{
 let time=0;
 const canvas={dataset:{}};
 const p=createFlightPassProfile(canvas,()=>time,true);
 const api=canvas.stallTrace;
 api.reset(0);
 p.callback(0);p.begin(1);
 time=4;p.finish(19,0);
 time=25;p.callback(25);
 time=51;p.callback(51);
 const s=api.snapshot();
 assert.equal(s.frames,1);
 assert.equal(s.intervals,2);
 assert.equal(s.missed,1);
 assert.equal(s.unresolved,1);
 assert.equal(s.rows[0].frame,null);
 assert.equal(s.rows[0].cpuMs,null);
 assert.equal(s.gpu,null);
 api.reset();
 assert.equal(api.snapshot().intervals,0);
 time=110;p.callback(110);
 time=127;p.callback(127);
 assert.equal(api.snapshot().intervals,1);
 assert.equal(api.snapshot().summary.cpuMs,null);
});

test('interval capacity and detailed event retention are independently bounded',()=>{
 const canvas={dataset:{}};
 let time=0;
 const trace=createStallTrace(canvas,()=>time,4,2);
 const api=canvas.stallTrace;
 api.reset();
 for(let i=0;i<7;i++){
  time=i*40;
  trace.callback(time);
 }
 const s=api.snapshot();
 assert.equal(s.intervals,4);
 assert.equal(s.missed,4);
 assert.equal(s.discarded,2);
 assert.equal(s.droppedIntervals,2);
 assert.deepEqual(s.rows.map(r=>r.endRaf),[120,160]);
 api.reset();
 assert.equal(api.snapshot().droppedIntervals,0);
 canvas.stallTrace={};
 trace.dispose();
 assert.deepEqual(canvas.stallTrace,{});
});
