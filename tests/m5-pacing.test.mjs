import assert from 'node:assert/strict';
import test from 'node:test';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

// A single burst of worker completions, after one slow render. Jobs are
// reservations for entire rings. The final mesh validity check runs later.
async function burst(count,pressure){
 let time=0;
 const budget=createFlightFrameBudget({dataset:{}},{now:()=>time,timeLimit:1000});
 function draw(ms){
  budget.begin();
  time+=ms;
  budget.finish();
  return budget.renderedUploads;
 }
 try{
  assert.equal(budget.terrain(18),null);
  assert.equal(draw(17),1);
  let frame=0;
  const granted=[];
  for(let i=0;i<count;i++){
   budget.terrain(15-i).then(()=>granted.push({i,frame}));
  }
  const reservations=[];
  for(frame=1;frame<=3;frame++){
   reservations.push(draw(pressure[frame-1]));
   await Promise.resolve();
  }
  reservations.push(draw(7));
  assert.deepEqual(granted.map(g=>g.i),Array.from({length:count},(_,i)=>i));
  assert.equal(budget.stats.maxWaitFrames,granted.at(-1).frame);
  assert.equal(budget.stats.peakReservations,Math.max(...reservations));
  return {reservations,granted,stats:budget.stats};
 }finally{budget.dispose();}
}

test('sustained pressure spreads the four Bjorli distant rings across three submissions',async()=>{
 const slow=[17,17,17];
 const three=await burst(3,slow);
 assert.deepEqual(three.reservations,[0,1,1,1]);
 assert.equal(three.stats.spreadTerrain,2);
 assert.equal(three.stats.deadline,1);
 const four=await burst(4,slow);
 assert.deepEqual(four.reservations,[0,1,1,2]);
 assert.equal(four.stats.spreadTerrain,2);
 assert.equal(four.stats.deadline,2);
});

test('all pressure permutations minimize the burst peak without extending a deadline',async()=>{
 for(let mask=0;mask<8;mask++){
  const times=[1,2,4].map(bit=>mask&bit?19:8);
  for(let n=1;n<=4;n++){
   const first=await burst(n,times);
   assert.equal(first.stats.peakReservations,Math.ceil(n/3));
   assert.ok(first.stats.maxWaitFrames<=3);
   assert.deepEqual(first,await burst(n,times));
  }
 }
});

test('unequal deadlines do not pull a later completion forward unnecessarily',async()=>{
 let t=0;
 const b=createFlightFrameBudget({dataset:{}},{now:()=>t});
 const grants=[];
 async function frame(){
  b.begin();t+=18;b.finish();
  await Promise.resolve();
 }
 try{
  assert.equal(b.terrain(16),null);
  b.terrain(15).then(()=>grants.push(15));
  await frame();
  b.terrain(14).then(()=>grants.push(14));
  await frame();
  assert.deepEqual(grants,[]);
  await frame();
  assert.deepEqual(grants,[15]);
  await frame();
  assert.deepEqual(grants,[15,14]);
  assert.equal(b.stats.deadline,2);
  assert.equal(b.stats.spreadTerrain,0);
 }finally{b.dispose();}
});

test('adjacent arrival bursts avoid stacking two early releases into one turn',async()=>{
 let t=0;
 const b=createFlightFrameBudget({dataset:{}},{now:()=>t});
 const uploads=[];
 try{
  for(let frame=0;frame<5;frame++){
   if(frame<3)assert.equal(b.terrain(16),null);
   if(frame<2){
    b.terrain(15-2*frame);
    b.terrain(14-2*frame);
   }
   b.begin();t+=frame===0?16:4;b.finish();
   uploads.push(b.renderedUploads);
  }
  assert.deepEqual(uploads,[1,1,2,1,2]);
 }finally{b.dispose();}
});
