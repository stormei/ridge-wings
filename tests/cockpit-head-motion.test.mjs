import test from 'node:test';import assert from 'node:assert/strict';
import {createCockpitHeadMotion} from '../src/rendering/cockpit/cockpit-head-motion.js';
test('steady 1G flight has no repetitive motion, regardless of time',()=>{
 const h=createCockpitHeadMotion();for(let i=0;i<12000;i++)h.update(1/120);assert.ok(Object.values(h.state).every(v=>v===0));
});
test('actual acceleration displaces head opposite acceleration and then settles',()=>{
 const h=createCockpitHeadMotion();for(let i=0;i<60;i++)h.update(1/120,{nx:.3,ny:.4,nz:1.5});assert.ok(h.state.sway<0&&h.state.fore<0&&h.state.heave<0);
 for(let i=0;i<600;i++)h.update(1/120);assert.ok(Object.values(h.state).every(v=>Math.abs(v)<1e-8));
});
test('rotational lag responds to body rates without attitude-wrap spikes',()=>{
 const h=createCockpitHeadMotion();for(let i=0;i<60;i++)h.update(1/120,{p:.4,q:.3,r:.2});assert.ok(h.state.roll<0&&h.state.pitch<0&&h.state.yaw<0);
 h.reset();assert.ok(Object.values(h.state).every(v=>v===0));
});
test('extreme telemetry is bounded; pause freezes response; invalid data stays finite',()=>{
 const h=createCockpitHeadMotion();for(let i=0;i<120;i++)h.update(1/120,{nx:100,ny:-100,nz:100,p:100,q:100,r:100});assert.ok(Object.values(h.state).every(v=>Math.abs(v)<=.022));
 const before={...h.state};h.update(0);assert.deepEqual(h.state,before);h.update(.05,{nx:NaN,nz:NaN});assert.ok(Object.values(h.state).every(Number.isFinite));
});
test('response remains comparable across integration rates',()=>{
 const a=createCockpitHeadMotion(),b=createCockpitHeadMotion();for(let i=0;i<120;i++)a.update(1/120,{nz:1.4});for(let i=0;i<60;i++)b.update(1/60,{nz:1.4});assert.ok(Math.abs(a.state.heave-b.state.heave)<1e-8);
});
