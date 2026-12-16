import test from 'node:test';
import assert from 'node:assert/strict';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {createFlightPassProfile} from '../src/rendering/babylon/flight-pass-profile.js';

function fixture(options){
 const canvas={dataset:{}},page=new EventTarget();
 let t=0;
 const budget=createFlightFrameBudget(canvas,{now:()=>t,page,timeLimit:1000,...options});
 const draw=(ms=8,shadows=false,cabin=true,outdoor=true,filtering=false)=>{
  budget.begin();
  budget.shadows(shadows);
  const scheduled=budget.captures(cabin,outdoor,filtering,false,false);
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
 assert.equal(budget.terrain(18),null);
 assert.deepEqual(draw(),{cabin:false,outdoor:false});
 assert.equal(budget.renderedUploads,1);
 assert.deepEqual(draw(),{cabin:true,outdoor:false});
 assert.deepEqual(draw(10,false,false),{cabin:false,outdoor:true});
 assert.deepEqual(draw(10,false,true,false,true),{cabin:false,outdoor:false});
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
 assert.deepEqual(draw(17,true),{cabin:true,outdoor:true});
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
 draw();
 budget.terrain(17);
 assert.equal(budget.deferMovingShadows(),false);
 draw();
 assert.equal(budget.deferMovingShadows(),false);
 assert.equal(budget.stats.deferredShadows,1);
 budget.dispose();
});
