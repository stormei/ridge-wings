import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeFrames} from '../src/flight/flight-performance.js';
test('frame diagnostics capture stalls instead of hiding them in a single FPS reading',()=>{
 const frames=Array.from({length:120},(_,i)=>({gap:i<12?100:16,cpu:4,render:2}));
 const result=summarizeFrames(frames);
 assert.equal(result.p95,100);assert.equal(result.stalls,12);assert.equal(result.cpu,4);assert.equal(result.render,2);
 assert.ok(result.fps<42);
});

test('enabled FPS controller exposes a working cancellation action',async()=>{
 const oldLocation=globalThis.location,oldDocument=globalThis.document;
 try{
  globalThis.location={search:'?perf=1'};globalThis.document={hidden:false,createElement:()=>({style:{},textContent:''}),body:{append(){}}};
  const {createFlightPerformance}=await import('../src/flight/flight-performance.js'),canvas={dataset:{},width:1920,height:1080},p=createFlightPerformance(canvas);
  p.startBenchmark(()=>({view:'Field edge',trees:true,photo:false,ready:true}));assert.equal(canvas.dataset.flightBenchmarkState,'preparing');
  p.cancelBenchmark();p.begin(performance.now());p.end();assert.equal(JSON.parse(canvas.dataset.flightBenchmark).invalid,true);
 }finally{if(oldLocation===undefined)delete globalThis.location;else globalThis.location=oldLocation;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
});
test('disabled FPS controller has harmless cancellation and measurement methods',async()=>{
 const old=globalThis.location;try{globalThis.location={search:''};const {createFlightPerformance}=await import('../src/flight/flight-performance.js'),p=createFlightPerformance({});p.cancelBenchmark();assert.equal(p.measure('work',()=>42),42);}finally{if(old===undefined)delete globalThis.location;else globalThis.location=old;}
});
