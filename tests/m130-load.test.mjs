import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightLoad} from '../src/rendering/babylon/flight-load.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

test('pressure rises under sustained load and recovers gradually without changing quality',()=>{
 const {observe,stats}=createFlightLoad(14);
 for(let i=0;i<60;i++)observe(6);
 observe(55);
 assert.equal(stats.level,0);
 for(let i=0;i<20;i++)observe(19);
 assert.equal(stats.level,2);
 assert.equal(stats.worldMs,3.1);
 for(let i=0;i<7;i++)observe(2);
 assert.equal(stats.level,2);
 for(let i=0;i<40;i++)observe(2);
 assert.equal(stats.worldMs,4.6);
});
test('delayed GPU pressure expires and suspended frames clear the controller',()=>{
 const {observe,stats}=createFlightLoad(14);
 observe(5,16);
 for(let i=0;i<7;i++)observe(5);
 assert.equal(stats.level,2);
 for(let i=0;i<150;i++)observe(5);
 assert.equal(stats.gpuMs,null);
 assert.equal(stats.level,0);
 observe(5,20);
 observe(300);
 assert.equal(stats.gpuMs,null);
});
test('include simulation time, retain urgent jobs, reserve arrival deadlines and reject stale counters',()=>{
 let now=0,arrivals=0;
 const owner={pending:true,step(){arrivals++;}};
 const budget=createFlightFrameBudget({dataset:{}},{adaptive:true,now:()=>now});
 const engine={getCaps:()=>({timerQuery:true}),gpuTimeInFrameForMainPass:{counter:{current:19e6,count:1}}};
 for(let i=0;i<28;i++){
  budget.beginWorld(now,{x:0,z:0},{vx:20,vz:0});now+=13;budget.begin();
  budget.sampleGpu(engine);budget.endSample(engine);
  now+=3;
  if(i>10){
   assert.equal(budget.terrain(17),null);
   assert.equal(budget.hiddenByteLimit,0);
   budget.arrival(owner);
  }
  budget.finish();
 }
 assert.equal(budget.stats.gpuSamples,0);
 assert.equal(budget.stats.adaptive.cpuMs,16);
 assert.equal(budget.stats.adaptive.level,2);
 assert.equal(arrivals,4);
 budget.dispose();
});
test('sustained moderate demand never becomes critical and relieves an earlier overload',()=>{
 const {observe,stats}=createFlightLoad(14);
 for(let i=0;i<150;i++)observe(14);
 assert.equal(stats.level,1);
 assert.equal(stats.critical,0);
 for(let i=0;i<30;i++)observe(18);
 assert.equal(stats.level,2);
 for(let i=0;i<60;i++)observe(14);
 assert.equal(stats.level,1);
 for(let i=0;i<60;i++)observe(12);
 assert.equal(stats.level,0);
});
