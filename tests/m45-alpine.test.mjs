import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {alpineSurfaceFor,alpineDriftsFor} from '../src/rendering/babylon/alpine-surface.js';

test('alpine material follows Bjorli cameras and excludes older comparison profiles',()=>{
 for(const camera of ['&preview=cockpit','&sceneryreview=explorer']){
  const url='?location=bjorli'+camera;
  assert.ok(alpineSurfaceFor(url));
  assert.ok(alpineDriftsFor(url));
  assert.ok(alpineSurfaceFor(url+'&alpineDrifts=0'));
  assert.equal(alpineDriftsFor(url+'&alpineDrifts=0'),false);
  for(const flag of ['scenery45','valleyAir','scenery44','scenery42','scenery41','rockDetail','terrainRealism']){
   assert.equal(alpineSurfaceFor(url+'&'+flag+'=0'),false);
   assert.equal(alpineDriftsFor(url+'&'+flag+'=0&alpineDrifts=1'),false);
  }
 }
 assert.equal(alpineSurfaceFor('?location=molde'),false);
});

function material(flag,tier,drifts=1){
 return execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&atmosphere=${tier}&scenery45=${flag}&alpineDrifts=${drifts}'};
  const {groundWGSL,elevationWGSL}=await import('./bjorli-ground.js');
  const {rockSurfaceWGSL}=await import('./rock-surface.js');
  const {alpineSurface,snowSourceWGSL,snowSurfaceWGSL}=await import('./alpine-surface.js');
  console.log(elevationWGSL,alpineSurface?snowSourceWGSL:'',groundWGSL,rockSurfaceWGSL,alpineSurface?snowSurfaceWGSL:'');
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),encoding:'utf8'});
}

for(const tier of ['standard','cinematic']){
 test(tier+' keeps the sample budget and transforms both rock gradients at the new scale',()=>{
  const old=material(0,tier),current=material(1,tier);
  const samples=s=>s.match(/(?:textureSample\w*|cliffPlanes|groundNoise)\(/g);
  assert.deepEqual(samples(current),samples(old));
  const opening=material(1,tier,0);
  assert.deepEqual(samples(current),samples(opening));
  assert.doesNotMatch(opening,/snowBands|seamIce|jointBand/);
  assert.match(current,/snowBands=vec2f\(warp,offsetVein\)/);
  assert.match(current,/let lee=dot\(snowSlope.xz,transport\)/);
  assert.match(current,/let seamIce=.*smoothstep\([^)]+footprint\)/);
  assert.match(current,/let exposedIce=firn\*/);
  assert.match(current,/jointBand\*\(1\.\+\.52\*broad\)-\.19\*cutting/);
  assert.match(old,/shear\*q\/113\./);
  assert.doesNotMatch(old,/snowSource/);
  assert.match(current,/shear\*q\/76\..*shear\*geoDx\/76\.,shear\*geoDy\/76\./);
  assert.match(current,/let slopeShelter=.*elevSample/);
  assert.match(current,/let snowSource=[^;]+;[\s\S]*let rockyArea=[\s\S]*snowCover=evidence\*deposit\*hold/);
  assert.doesNotMatch(current.slice(current.indexOf('var snowCover')), /groundNoise|textureSample|cloudSolar|dpdx|dpdy/);
 });
}
