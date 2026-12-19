import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightClock,flightStepSeconds} from '../src/simulation/flight-clock.js';

test('fixed flight ticks survive slow and uneven presentation',()=>{
 assert.equal(flightStepSeconds,1/120);
 for(const fps of [10,24,30,59,60,144]){
  const clock=createFlightClock();
  let ticks=0;
  for(let i=0;i<fps*10;i++)ticks+=clock.advance(1/fps,1);
  assert.equal(ticks,1200);
 }
 const clock=createFlightClock();
 assert.equal([.012,.15,.021,.017].reduce((n,s)=>n+clock.advance(s,2),0),48);
});
test('pause retains phase, reset drops it and long stalls are bounded',()=>{
 const clock=createFlightClock();
 assert.equal(clock.advance(1/240,1),0);
 assert.equal(clock.advance(5,0),0);
 assert.equal(clock.advance(1/240,1),1);
 clock.advance(1/240,1);
 clock.reset();
 assert.equal(clock.advance(1/240,1),0);
 assert.equal(clock.advance(10,1),30);
 assert.throws(()=>clock.advance(NaN,1));
});
