import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

test('arrival shares visible upload, capture and shadow reservations with bounded progress',()=>{
 let steps=0,time=0;
 const owner={pending:4,step(){steps++;}};
 const budget=createFlightFrameBudget({dataset:{}},{page:new EventTarget(),now:()=>time});
 budget.terrain(17);
 for(let i=0;i<6;i++){
  budget.begin();
  budget.shadows(i===1);
  budget.captures(i===2,false,false,true,false);
  if(i===3)time+=17;
  budget.arrival(owner);
  budget.finish();
  assert.equal(steps,Math.max(0,i-2));
 }
 assert.equal(budget.stats.arrivalDeadline,1);
 owner.pending=0;
 budget.arrival(owner);
 budget.dispose();
 owner.pending=2;
 budget.arrival(owner);
 assert.equal(steps,3);
});
