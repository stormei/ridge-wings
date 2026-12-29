import {cloudSource,resolveSource} from './fixtures/cloud-reference.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {skipUnusedClearSkyShadowLength,skipUnusedShadowLengthResolve} from '../src/rendering/clouds/cloud-unused-shadow-length.js';

test('unused export optimization preserves all cloud lighting and keeps clear-sky haze support',()=>{
 const original=cloudSource,optimized=skipUnusedClearSkyShadowLength(original);
 const guard='#if defined(SHADOW_LENGTH) && defined(HAZE)';
 assert.ok(optimized.includes('if (!hitClouds) {\n    '+guard));
 assert.equal(optimized.replace(guard,'#ifdef SHADOW_LENGTH'),original);
});
test('unexpected upstream shader entry points cannot silently change rendering',()=>{
 assert.throws(()=>skipUnusedClearSkyShadowLength('void main() {}'),/shader changed/);
});

test('unused shadow export resolve preserves the complete colour path and diagnostic output',()=>{
 const original=resolveSource,optimized=skipUnusedShadowLengthResolve(original);
 assert.equal((optimized.match(/outputShadowLength = 0.0;/g)||[]).length,5);
 const restored=optimized.replace(/\n#ifdef DEBUG_SHOW_SHADOW_LENGTH\n(outputShadowLength = [^;]+;)\n#else\noutputShadowLength = 0.0;\n#endif\n/g,'$1');
 assert.equal(restored,original);
 assert.throws(()=>skipUnusedShadowLengthResolve('void main() {}'),/shader changed/);
});
