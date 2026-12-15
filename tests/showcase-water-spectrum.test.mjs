import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaterSpectrum,WATER_WAVE_COUNT} from '../src/showcase/showcase-water-spectrum.js';
test('showcase waves use small physical scales and deep-water dispersion',()=>{
 const waves=createWaterSpectrum();assert.equal(waves.length,WATER_WAVE_COUNT);
 for(const w of waves){const k=Math.hypot(w.x,w.z),length=2*Math.PI/k;
  assert.ok(length<=8.00001&&length>.1);assert.ok(w.slope/k<.1);
  assert.ok(Math.abs(w.omega*w.omega-9.81*k)<1e-9);
 }
});
test('wave frequencies and phases are deterministic but not a regular lattice',()=>{
 const waves=createWaterSpectrum();assert.deepEqual(waves,createWaterSpectrum());
 const ratios=waves.slice(1).map((w,i)=>Math.hypot(w.x,w.z)/Math.hypot(waves[i].x,waves[i].z));
 assert.ok(Math.max(...ratios)-Math.min(...ratios)>.05);
 assert.equal(new Set(waves.map(w=>w.phase)).size,WATER_WAVE_COUNT);
});
test('wind controls slope energy and propagation direction',()=>{
 const calm=createWaterSpectrum(0),a=createWaterSpectrum(7,0),b=createWaterSpectrum(14,180);
 assert.ok(calm.every(w=>w.slope===0));
 a.forEach((w,i)=>{assert.ok(Math.abs(b[i].slope/w.slope-Math.sqrt(2))<1e-10);assert.ok(Math.abs(w.x+b[i].x)<1e-10);assert.ok(Math.abs(w.z+b[i].z)<1e-10);});
});
