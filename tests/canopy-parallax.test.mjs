import test from 'node:test';
import assert from 'node:assert/strict';
import {cockpitLookup,canopyParallaxGLSL} from '../src/rendering/cockpit/canopy-parallax.js';
import fs from 'node:fs';
test('runtime uses measured depth with confidence rejection, not a box surface',()=>{
 const shader=fs.readFileSync(new URL('../src/rendering/cockpit/canopy-cues.js',import.meta.url),'utf8');
 assert.ok(shader.includes('cockpitDepthLookup(uCockpitDepth,localPosition'));
 assert.ok(!shader.includes('local=cockpitLookup('));
 assert.ok(shader.includes('occupied*projected.w'));
 assert.ok(canopyParallaxGLSL.includes('previousGap<=0.0&&gap>=0.0'));
 assert.ok(canopyParallaxGLSL.includes('smoothstep(.008,.025,error)'));
});
const lo=[-1,-1,-1],hi=[1,1,1],eye=[0,0,0];
test('lookup at capture eye leaves cube axes unchanged',()=>{
 for(const d of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]])assert.deepEqual(cockpitLookup(eye,d,eye,lo,hi),d);
});
test('surface position changes lookup direction towards the same box hit',()=>{
 const ray=cockpitLookup([.5,0,0],[0,0,-1],eye,lo,hi);
 assert.ok(Math.abs(ray[0]-.4472135955)<1e-9);assert.ok(Math.abs(ray[2]+.894427191)<1e-9);
});
test('parallel misses and outward rays are finite and fall back unchanged',()=>{
 assert.deepEqual(cockpitLookup([2,0,0],[0,0,1],eye,lo,hi),[0,0,1]);
 assert.deepEqual(cockpitLookup([2,0,0],[1,0,0],eye,lo,hi),[1,0,0]);
 assert.deepEqual(cockpitLookup([2,0,0],[-1,0,0],eye,lo,hi),[1,0,0]);
});
