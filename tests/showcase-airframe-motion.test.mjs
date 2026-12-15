import test from 'node:test';
import assert from 'node:assert/strict';
import {showcaseAirframeMotion} from '../src/showcase/showcase-airframe-motion.js';
test('showcase gusts are deterministic, continuous and restrained',()=>{
 let last=showcaseAirframeMotion(0);
 for(let t=.01;t<240;t+=.01){
  const m=showcaseAirframeMotion(t);
  assert.deepEqual(m,showcaseAirframeMotion(t));
  assert.ok(Math.abs(m.roll)<=.057&&Math.abs(m.pitch)<=.018);
  assert.ok(m.load>=.55&&m.load<=1.45);
  assert.ok(Math.abs(m.roll-last.roll)<.005);
  assert.ok(Math.abs(m.load-last.load)<.03);last=m;
 }
 assert.notDeepEqual(showcaseAirframeMotion(10),showcaseAirframeMotion(20));
 assert.ok(showcaseAirframeMotion(10,.5).load>showcaseAirframeMotion(10,0).load);
});
