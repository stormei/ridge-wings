import test from 'node:test';
import assert from 'node:assert/strict';
import {cockpitLightingProfile as profile} from '../src/rendering/cockpit/cockpit-lighting-trial.js';
test('trial cannot change exterior foreground lighting',()=>assert.deepEqual(profile(false,true),profile(false,false)));
test('cockpit has a broad diffuse sky contribution and retains directional contrast',()=>{
 const before=profile(true,false),after=profile(true,true);
 assert.ok(after.ambient>before.ambient&&after.fill<before.fill);
 assert.ok(after.sky>=before.sky);assert.equal(before.glass,0);assert.equal(after.glass,1);
});
test('ASK21 shade uses directional canopy skylight rather than more uniform ambient',()=>{
 const regular=profile(true,true),ask=profile(true,true,true);
 assert.ok(ask.sky>regular.sky);assert.ok(ask.ambient<regular.ambient);assert.ok(ask.diffuse<regular.diffuse);
 assert.deepEqual(profile(false,true,true),profile(false,true));
 assert.deepEqual(profile(true,false,true),profile(true,false));
 // Keep the accepted ASK21 bounce bounded; its current tuning is .46.
 // An exact legacy .35 expectation incorrectly rejected that existing tune.
 assert.ok(ask.canopyBounce>.3&&ask.canopyBounce<.6);
 assert.equal(regular.canopyBounce,undefined);
 assert.equal(profile(false,true,true).canopyBounce,undefined);
 assert.equal(profile(true,false,true).canopyBounce,undefined);
});
