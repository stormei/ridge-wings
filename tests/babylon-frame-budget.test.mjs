import test from 'node:test';
import assert from 'node:assert/strict';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {createFlightPassProfile} from '../src/rendering/babylon/flight-pass-profile.js';

function fixture(options){
 const canvas={dataset:{}},page=new EventTarget();
 let t=0;
 const budget=createFlightFrameBudget(canvas,{now:()=>t,page,timeLimit:1000,...options});
 const draw=(ms=8,shadows=false,cabin=true,outdoor=true,continuing=false,mirror=false)=>{
  budget.begin();
  budget.shadows(shadows);
  const scheduled=budget.captures(cabin,outdoor,continuing,false,false,mirror);
  t+=ms;
  budget.finish();
  return scheduled;
 };
 return {canvas,page,budget,draw};
}

test('a terrain publication wins over warm probes, but cold histories remain mandatory',()=>{
 const {budget,draw}=fixture();
 assert.equal(budget.terrain(12,true),null);
 assert.deepEqual(budget.captures(true,true,false,true,true),{cabin:true,outdoor:true});
 budget.finish();
 assert.equal(budget.stats.seedOverlap,1);
 assert.equal(budget.stats.overlap,1);
 assert.equal(budget.terrain(18),null);
 assert.deepEqual(draw(),{cabin:false,outdoor:false});
 assert.equal(budget.renderedUploads,1);
 assert.deepEqual(draw(),{cabin:true,outdoor:false});
 assert.deepEqual(draw(10,false,false),{cabin:false,outdoor:true});
 // An outdoor continuation is explicit and advances only on a grant.
 assert.deepEqual(draw(10,false,false,true,true),{cabin:false,outdoor:true});
 assert.deepEqual(draw(10,true),{cabin:false,outdoor:false});
 budget.dispose();
});

test('busy frames never postpone a reflection capture or distant update indefinitely',async()=>{
 const {budget,draw}=fixture();
 assert.equal(budget.terrain(16),null);
 let done=false;
 const pending=budget.terrain(15).then(()=>{done=true;});
 for(let i=0;i<3;i++){
  assert.deepEqual(draw(17,true),{cabin:false,outdoor:false});
  assert.equal(done,false);
 }
 await pending;
 assert.equal(budget.stats.maxWaitFrames,3);
 assert.equal(budget.stats.deadline,1);
 // Equal deadlines never force both probes into one submission.
 assert.deepEqual(draw(17,true),{cabin:true,outdoor:false});
 assert.deepEqual(draw(17,true),{cabin:false,outdoor:true});
 assert.equal(budget.stats.cabin,1);
 assert.equal(budget.stats.outdoor,1);
 assert.equal(budget.stats.maxProbeWait,4);
 budget.dispose();
});

test('without conflicting work admit one distant surface before each render',async()=>{
 const {budget,draw}=fixture();
 assert.equal(budget.terrain(15),null);
 const sequence=[];
 const a=budget.terrain(14).then(()=>sequence.push(14));
 const b=budget.terrain(13).then(()=>sequence.push(13));
 draw();
 await a;
 assert.deepEqual(sequence,[14]);
 draw();
 await b;
 assert.deepEqual(sequence,[14,13]);
 assert.equal(budget.stats.maxWaitFrames,2);
 budget.dispose();
});

test('hidden pages, disposal and the real-time watchdog release queued surfaces', {timeout:1000},async()=>{
 const {budget,page}=fixture({timeLimit:20});
 budget.terrain(18);
 const waiting=budget.terrain(14);
 page.hidden=true;
 page.dispatchEvent(new Event('visibilitychange'));
 await waiting;
 assert.equal(budget.terrain(14),null);
 assert.equal(budget.stats.deadline,0);
 page.hidden=false;
 await budget.terrain(14);
 assert.equal(budget.stats.deadline,1);
 const pending=budget.terrain(14);
 budget.dispose();
 await pending;
 assert.equal(budget.stats.deadline,1);
});

test('opting out or using the non-streaming path keeps the original reflection schedule',()=>{
 for(const enabled of [true,false]){
  const {budget,draw}=fixture({enabled});
  if(!enabled){
   assert.equal(budget.terrain(18),null);
   assert.equal(budget.terrain(14),null);
  }
  assert.deepEqual(draw(25,true),{cabin:true,outdoor:true});
  budget.dispose();
 }
});

test('flight profiler attributes target binds, uploads and delayed intervals to the correct frame',()=>{
 const canvas={dataset:{pipelinesSync:'10'}},data=canvas.dataset;
 let t=100;
 const p=createFlightPassProfile(canvas,()=>t);
 const target={name:'Me outdoor',onBeforeBindObservable:new Observable(),onAfterUnbindObservable:new Observable()};
 const scene={customRenderTargets:[target]};
 target.renderTarget={gpuTimeInFrame:{counter:{count:2,current:1760000}}};
 p.begin(57);
 t+=2;p.mark('camera');
 assert.equal(p.measure('terrainUpload',()=>{t+=6;return 9;}),9);
 t+=1;p.mark('syncObjects');
 p.targets(scene);
 p.targets(scene);
 assert.equal(target.onBeforeBindObservable.observers.length,1);
 target.onBeforeBindObservable.notifyObservers(target);
 t+=3;
 target.onAfterUnbindObservable.notifyObservers(target);
 t+=21;p.mark('sceneRender');
 data.pipelinesSync='14';
 p.finish(620,1);
 assert.equal(JSON.parse(data.flightPasses).peaks['Me outdoor'],3);
 assert.deepEqual(JSON.parse(data.flightPasses).gpuMs,{'Me outdoor':1.76});
 t+=11;
 p.begin(58);
 t+=3;
 p.finish(300,0);
 const [slow]=JSON.parse(data.flightPassStalls);
 assert.deepEqual(slow,{at:100,frame:57,cpu:33,gap:44,draws:620,terrain:1,pipelines:4,
  stages:{camera:2,terrainUpload:6,syncObjects:7,sceneRender:24},targets:{'Me outdoor':3}});
});

test('a moving scenery shadow yields only one frame when successive close uploads arrive',()=>{
 const {budget,draw}=fixture();
 budget.terrain(18);
 assert.equal(budget.deferMovingShadows(),true);
 draw(8,false,false,false);
 budget.terrain(17);
 assert.equal(budget.deferMovingShadows(),false);
 draw(8,false,false,false);
 assert.equal(budget.deferMovingShadows(),false);
 assert.equal(budget.stats.deferredShadows,1);
 budget.dispose();
});

test('pass profiling keeps a bounded median of distinct, usable GPU completions',()=>{
 const canvas={dataset:{}},p=createFlightPassProfile(canvas,()=>0);
 const counter={count:0,current:0};
 const target={name:'cabin',onBeforeBindObservable:new Observable(),onAfterUnbindObservable:new Observable(),
  renderTarget:{gpuTimeInFrame:{counter}}};
 p.targets({customRenderTargets:[target]});
 for(let frame=1;frame<=180;frame++){
  p.begin(frame);
  target.onBeforeBindObservable.notifyObservers(target);
  counter.count=frame;
  counter.current=frame>160?0:frame*100000;
  target.onAfterUnbindObservable.notifyObservers(target);
  target.onBeforeBindObservable.notifyObservers(target);
  target.onAfterUnbindObservable.notifyObservers(target);
  p.finish(1,0);
 }
 const report=JSON.parse(canvas.dataset.flightPasses);
 assert.equal(report.gpuSamples.cabin,160);
 assert.equal(report.gpuMedianMs.cabin,10.05);
 assert.equal(report.gpuMs.cabin,16);
});

test('sampled GPU pressure defers optional work once and expires without blocking subsequent frames',()=>{
 const {budget,draw}=fixture();
 const counter={current:0};
 const engine={getCaps:()=>({timerQuery:true}),enableGPUTimingMeasurements:false,gpuTimeInFrameForMainPass:{counter}};
 budget.terrain(18);
 for(let i=0;i<15;i++)draw(5,false,false,false);
 budget.begin();
 budget.sampleGpu(engine);
 assert.equal(engine.enableGPUTimingMeasurements,true);
 budget.endSample(engine);
 assert.equal(engine.enableGPUTimingMeasurements,false);
 budget.finish();
 counter.current=18_200_000;
 for(let i=0;i<7;i++)draw(5,false,false,false);
 assert.equal(budget.stats.gpuSamples,0);
 assert.equal(draw(5,false,true,false).cabin,false);
 assert.equal(budget.stats.gpuMs,18.2);
 assert.equal(budget.stats.gpuSamples,1);
 assert.equal(budget.stats.gpuDeferrals,1);
 assert.equal(draw(5,false,true,false).cabin,true);
 for(let i=0;i<120;i++)draw(5,false,false,false);
 assert.equal(draw(5,false,true,false).cabin,true);
 budget.dispose();
});

test('the scheduler leaves an external GPU profiler running and ignores unsupported devices',()=>{
 for(const active of [true,false]){
  const {budget,draw}=fixture();
  const engine={getCaps:()=>({timerQuery:active}),enableGPUTimingMeasurements:active};
  budget.terrain(16);
  for(let i=0;i<15;i++)draw(5,false,false,false);
  budget.sampleGpu(engine);
  assert.equal(engine.enableGPUTimingMeasurements,active);
  budget.endSample(engine);
  assert.equal(engine.enableGPUTimingMeasurements,active);
  assert.equal(budget.stats.gpuSamples,0);
  budget.dispose();
 }
});

test('warm face pairs and GGX continuations yield to the mirror, shadows and cabin without skipping stages',()=>{
 const {budget,draw}=fixture();
 budget.terrain(16);
 draw(5,false,false,false);
 const steps=['faces 0/4','faces 1/5','faces 2/3','GGX 1','GGX tail'];
 const executed=[];
 let cabin=false;
 for(let i=0;i<15&&steps.length;i++){
  const mirror=i%2===1,shadow=i===2;
  if(i===1)cabin=true;
  const job=draw(6,shadow,cabin,true,steps.length<5,mirror);
  if(mirror||shadow)assert.deepEqual(job,{cabin:false,outdoor:false});
  assert.ok(!job.cabin||!job.outdoor);
  if(job.cabin){executed.push('cabin');cabin=false;}
  if(job.outdoor)executed.push(steps.shift());
 }
 assert.deepEqual(executed,['faces 0/4','cabin','faces 1/5','faces 2/3','GGX 1','GGX tail']);
 assert.equal(budget.stats.continuations,4);
 assert.equal(budget.stats.outdoor,1);
 assert.equal(budget.stats.mirrorOverlap,0);
 assert.equal(budget.stats.overlap,0);
 budget.dispose();
});

test('alternating shadow and mirror frames leave a continuation for the first open slot',()=>{
 const {budget,draw}=fixture();
 budget.terrain(16);
 draw(5,false,false,false);
 for(let i=0;i<5;i++){
  assert.equal(draw(18,i%2===1,false,true,true,i%2===0).outdoor,false);
 }
 assert.equal(draw(5,false,false,true,true).outdoor,true);
 assert.equal(budget.stats.maxProbeWait,5);
 assert.equal(budget.stats.mirrorOverlap,0);
 assert.equal(budget.stats.overlap,0);
 // Without an opening, an alternating sequence still has a deadline.
 for(let i=0;i<7;i++){
  assert.equal(draw(18,i%2===1,false,true,true,i%2===0).outdoor,i===6);
 }
 assert.equal(budget.stats.maxProbeWait,6);
 assert.equal(budget.stats.mirrorOverlap,1);
 budget.dispose();
});

test('a continuously visible close mirror cannot starve either reflection queue',()=>{
 const {budget,draw}=fixture();
 budget.terrain(18);
 draw(5,false,false,false);
 for(let i=0;i<30;i++){
  const grant=draw(20,false,true,true,true,true);
  assert.ok(!grant.cabin||!grant.outdoor);
 }
 assert.ok(budget.stats.cabin>5&&budget.stats.continuations>5);
 assert.equal(budget.stats.overlap,0);
 assert.equal(budget.stats.mirrorOverlap,budget.stats.cabin+budget.stats.continuations);
 budget.dispose();
});

test('a waiting continuation can reserve one moving-shadow slot within the cascade margins',()=>{
 const {budget,draw}=fixture();
 budget.terrain(18);
 draw(8,false,false,true,true);
 draw(8,false,false,true,true,true);
 assert.equal(budget.deferMovingShadows(),true);
 assert.deepEqual(draw(8,false,false,true,true),{cabin:false,outdoor:true});
 assert.equal(budget.deferMovingShadows(),false);
 budget.dispose();
});

test('M81 reserves the view change and teleport, with no delay for cold probes',()=>{
 const {budget}=fixture();
 const camera={near:.035,position:{x:0,y:1,z:2}};
 budget.terrain(16,true);
 budget.begin(camera);
 budget.finish();
 camera.near=.3;
 budget.begin(camera);
 assert.deepEqual(budget.captures(true,true,false,false,false),{cabin:false,outdoor:false});
 budget.finish();
 camera.position.x=2;
 budget.begin(camera);
 assert.equal(budget.captures(true,false,false,false,false).cabin,true);
 budget.finish();
 camera.position.x+=1000;
 budget.terrain(16,true);
 budget.begin(camera);
 assert.equal(budget.unusedTerrainSlot,false);
 assert.deepEqual(budget.captures(true,true,false,true,true),{cabin:true,outdoor:true});
 assert.equal(budget.stats.transitions,2);
 budget.finish();
 budget.dispose();
});

test('water refresh reserves optional preparation but cannot starve arrival',()=>{
 const {budget}=fixture({frameLimit:2});
 let steps=0;
 const owner={pending:true,step(){steps++;}};
 budget.terrain(18,true);
 for(let i=0;i<3;i++){
  budget.begin();
  budget.captures(false,false,false,false,false);
  budget.waterCapture();
  assert.equal(budget.unusedTerrainSlot,false);
  budget.arrival(owner);
  budget.finish();
 }
 assert.equal(steps,1);
 assert.equal(budget.stats.arrivalDeadline,1);
 budget.begin();budget.arrival(owner);budget.finish();
 assert.equal(steps,2);
 budget.dispose();
});
