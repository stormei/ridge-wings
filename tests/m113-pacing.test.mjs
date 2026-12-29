import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

test('sustained missed frames shrink speculative work and only a sustained recovery restores it',()=>{
 let clock=0;
 const budget=createFlightFrameBudget({dataset:{}},{now:()=>clock,page:new EventTarget()});
 function tick(gap){
  clock+=gap;
  assert.equal(budget.terrain(17),null);
  budget.begin();
  const limit=budget.hiddenByteLimit;
  budget.finish();
  return limit/1048576;
 }
 assert.deepEqual([0,33,33,33,16,16,16,16,16,16].map(tick),[8,8,8,4,4,4,4,4,4,8]);
 assert.deepEqual([33,33,33,1000].map(tick),[8,8,4,8]);
 assert.equal(budget.stats.deferredTerrain,0);
 budget.dispose();
});
