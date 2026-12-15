import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {skipUnusedClearSkyShadowLength,skipUnusedShadowLengthResolve} from '../src/rendering/clouds/cloud-unused-shadow-length.js';

test('unused export optimization preserves all cloud lighting and keeps clear-sky haze support',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const original=effect.cloudsPass.currentMaterial.fragmentShader,optimized=skipUnusedClearSkyShadowLength(original);
 const guard='#if defined(SHADOW_LENGTH) && defined(HAZE)';
 assert.ok(optimized.includes('if (!hitClouds) {\n    '+guard));
 assert.equal(optimized.replace(guard,'#ifdef SHADOW_LENGTH'),original);
 effect.dispose();
});
test('unexpected upstream shader entry points cannot silently change rendering',()=>{
 assert.throws(()=>skipUnusedClearSkyShadowLength('void main() {}'),/shader changed/);
});

test('unused shadow export resolve preserves the complete colour path and diagnostic output',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const original=effect.cloudsPass.resolveMaterial.fragmentShader,optimized=skipUnusedShadowLengthResolve(original);
 assert.equal((optimized.match(/outputShadowLength = 0.0;/g)||[]).length,5);
 const restored=optimized.replace(/\n#ifdef DEBUG_SHOW_SHADOW_LENGTH\n(outputShadowLength = [^;]+;)\n#else\noutputShadowLength = 0.0;\n#endif\n/g,'$1');
 assert.equal(restored,original);
 assert.throws(()=>skipUnusedShadowLengthResolve('void main() {}'),/shader changed/);
 effect.dispose();
});
