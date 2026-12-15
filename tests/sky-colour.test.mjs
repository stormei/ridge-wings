import test from 'node:test';import assert from 'node:assert/strict';import {skyPalette,horizonColour} from '../src/rendering/clouds/sky-colour.js';
test('low sun warms only the sun-facing horizon',()=>{
 const p=skyPalette(.08),sun={x:1,z:0},toward=horizonColour(p.horizon,p.warm,p.golden,sun,sun),away=horizonColour(p.horizon,p.warm,p.golden,{x:-1,z:0},sun);
 assert.ok(toward.r>away.r);assert.ok(toward.b<away.b);assert.ok(away.equals(p.horizon));
});
test('midday retains blue sky and twilight darkens sky and fill together',()=>{
 const day=skyPalette(.8),night=skyPalette(-.1);assert.equal(day.golden,0);assert.ok(day.zenith.b>day.zenith.r);
 assert.ok(night.horizon.r<day.horizon.r);assert.ok(night.upper.b<day.upper.b);assert.ok(night.fill.b<day.fill.b);
 assert.ok(Number.isFinite(horizonColour(day.horizon,day.warm,day.golden,{x:0,z:0},{x:0,z:0}).r));
});
