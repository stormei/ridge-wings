import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaterGpuTimer} from '../src/scenery/water/water-gpu-timer.js';

function fixture(supported=true){
 const dataset={},capture=[],counter={count:0,current:0};
 const engine={
  isWebGPU:true,getCaps:()=>({timerQuery:supported||undefined}),
  captureGPUFrameTime:enabled=>capture.push(enabled),getGPUFrameTimeCounter:()=>counter
 };
 function complete(ns){counter.count++;counter.current=ns;}
 return {dataset,capture,complete,renderer:{engine,domElement:{dataset}}};
}

test('missing timestamp-query is explicit and clears stale results',()=>{
 const {renderer,dataset,capture}=fixture(false);
 dataset.waterFrameGpuMs='17.5';
 const timer=createWaterGpuTimer(renderer);
 timer.begin();timer.end();timer.dispose();
 assert.equal(dataset.waterGpuTiming,'unavailable');
 assert.equal(dataset.waterFrameGpuMs,undefined);
 assert.equal(dataset.waterGpuSamples,'0');
 assert.deepEqual(capture,[]);
});

test('flight timing counts only newly completed frames and reports milliseconds',()=>{
 const {renderer,dataset,capture,complete}=fixture();
 complete(12000000);
 const timer=createWaterGpuTimer(renderer,{metric:'flightGpuMs',statusKey:'flightGpuTiming',samplesKey:'flightGpuSamples',sampleEvery:1});
 timer.begin();timer.end();
 assert.equal(dataset.flightGpuTiming,'pending');
 assert.equal(dataset.flightGpuMs,undefined);
 complete(2500000);timer.begin();timer.end();
 assert.equal(dataset.flightGpuMs,'2.50');
 assert.equal(dataset.flightGpuTiming,'available');
 timer.begin();timer.end();
 assert.equal(dataset.flightGpuSamples,'1');
 complete(NaN);timer.begin();
 complete(-1);timer.begin();
 assert.equal(dataset.flightGpuSamples,'1');
 complete(5000000);timer.begin();
 assert.equal(dataset.flightGpuMs,'3.00');
 assert.equal(dataset.flightGpuSamples,'2');
 timer.dispose();timer.dispose();
 complete(0);timer.begin();
 assert.equal(dataset.flightGpuSamples,'2');
 assert.equal(dataset.waterGpuTiming,undefined);
 assert.deepEqual(capture,[true,false]);
});

test('vegetation samples on its own cadence and shares the engine capture',()=>{
 const {renderer,dataset,capture,complete}=fixture();
 const a=createWaterGpuTimer(renderer,{metric:'gpuMs',statusKey:'gpuTiming',samplesKey:'gpuSamples',sampleEvery:3});
 const b=createWaterGpuTimer(renderer);
 complete(1000000);a.begin();b.begin();
 complete(9000000);a.begin();a.begin();
 assert.equal(dataset.gpuMs,'1.00');
 assert.equal(dataset.gpuSamples,'1');
 complete(6000000);a.begin();
 assert.equal(dataset.gpuMs,'2.00');
 assert.equal(dataset.waterFrameGpuMs,'1.00');
 assert.equal(dataset.waterReflectionGpuMs,undefined);
 a.dispose();assert.deepEqual(capture,[true]);
 b.dispose();assert.deepEqual(capture,[true,false]);
});

test('a whole-frame timestamp cannot time a single render pass',()=>{
 const {renderer,dataset,capture}=fixture();
 const timer=createWaterGpuTimer(renderer,{metric:'pass1GpuMs'});
 assert.equal(dataset.waterGpuTiming,'unavailable');
 timer.dispose();
 assert.deepEqual(capture,[]);
});

test('flight sampling releases timestamps only between completed samples',()=>{
 const {renderer,dataset,capture,complete}=fixture();
 const timer=createWaterGpuTimer(renderer,{metric:'flightGpuMs',samplesKey:'flightGpuSamples',sampleEvery:3});
 timer.begin();
 assert.deepEqual(capture,[true]);
 complete(5000000);timer.begin();
 assert.deepEqual(capture,[true,false]);
 complete(9000000);timer.begin();timer.begin();
 assert.deepEqual(capture,[true,false,true]);
 timer.begin();
 assert.equal(dataset.flightGpuSamples,'1');
 complete(10000000);timer.begin();
 assert.equal(dataset.flightGpuMs,'6.00');
 timer.dispose();timer.begin();
 assert.deepEqual(capture,[true,false,true,false]);
});

test('other observers retain timestamps during a flight sampling gap',()=>{
 const {renderer,capture,complete}=fixture();
 const timer=createWaterGpuTimer(renderer,{metric:'flightGpuMs',sampleEvery:15});
 const water=createWaterGpuTimer(renderer);
 complete(1000000);timer.begin();
 assert.deepEqual(capture,[true]);
 timer.dispose();
 assert.deepEqual(capture,[true]);
 water.dispose();
 assert.deepEqual(capture,[true,false]);
});

test('repeated zero timestamps release capture without reporting zero duration',()=>{
 const {renderer,dataset,capture,complete}=fixture();
 const timer=createWaterGpuTimer(renderer,{metric:'flightGpuMs',statusKey:'flightGpuTiming',samplesKey:'flightGpuSamples',sampleEvery:15});
 for(let i=0;i<4;i++){
  complete(0);timer.begin();
  assert.equal(dataset.flightGpuSamples,'0');
  assert.equal(dataset.flightGpuMs,undefined);
 }
 assert.equal(dataset.flightGpuTiming,'unavailable');
 timer.dispose();
 assert.deepEqual(capture,[true,false]);
});
