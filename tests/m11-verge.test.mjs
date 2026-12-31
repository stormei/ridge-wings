import test from 'node:test';
import assert from 'node:assert/strict';
import {groundWGSL} from '../src/rendering/babylon/bjorli-ground.js';
import {vergeDetailWGSL} from '../src/rendering/babylon/bjorli-verge.js';

test('local verge detail honors strip, exclusion, distance and footprint limits',()=>{
 assert.ok(groundWGSL.includes(vergeDetailWGSL));
 assert.match(vergeDetailWGSL,/allow\*uniforms.runwaySize.w\*smoothstep\(.08,.45,shoulder\)/);
 assert.match(vergeDetailWGSL,/abs\(localStrip.y\)/);
 assert.match(vergeDetailWGSL,/750.,dist/);
 assert.match(vergeDetailWGSL,/smoothstep\(1\.75,5\.5,footprint\)/);
 assert.doesNotMatch(vergeDetailWGSL,/textureSample|discard|dpdx|dpdy/);
});
