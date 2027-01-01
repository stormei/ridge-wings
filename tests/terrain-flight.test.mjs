import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {landscapePose} from '../src/rendering/flight-view-track.js';
import {trialSuffix,terrainTrial} from '../scripts/terrain-flight.mjs';
import {substrateShader} from '../src/rendering/babylon/terrain-substrate.js';
import {cutStripWGSL,mosaicWGSL} from '../src/rendering/babylon/terrain-mosaic.js';

function pose(heading,pitch,view){
 return reviewPose({heading,pitch,view,x:353,z:221,agl:5},
  {frame:{toSceneY:y=>y-583},elevationMsl:()=>583});
}
function pair(row){
 return [0,7].map(i=>({position:Vector3.FromArray(row,i),quaternion:Quaternion.FromArray(row,i+3).normalize()}));
}

test('only landscape poses omit aircraft receivers, independent of heading and pitch',()=>{
 for(const heading of [-180,-46,0,125,252,360])for(const pitch of [-89,-15,0,37]){
  const a=pose(heading,pitch,'landscape'),b=pose(heading+.2,pitch+.1,'landscape');
  assert.equal(landscapePose(...pair(a)),true);
  assert.equal(landscapePose(...pair(a.map((x,i)=>(x+b[i])*.5))),true);
  assert.equal(landscapePose(...pair(pose(heading,pitch,'cockpit'))),false);
  const [plane,eye]=pair(a);
  plane.position.x+=.11;
  assert.equal(landscapePose(plane,eye),false);
  plane.position.x-=.11;
  plane.quaternion.copyFrom(eye.quaternion);
  assert.equal(landscapePose(plane,eye),false);
 }
});

test('the trial is independently selectable without changing scale, sky or aircraft',()=>{
 assert.equal(trialSuffix([]),'');
 assert.equal(trialSuffix(['--terrain-detail']),'&terrainDetail=1');
 assert.deepEqual(terrainTrial(['--gpu-flow']),{terrainFlow:false,gpuFlow:true,terrainDetail:false});
 assert.equal(trialSuffix(['--terrain-flight']),'&terrainFlow=1&gpuFlow=1&terrainDetail=1');
});

test('both terrain layouts share one material transition without extra sampler bindings',()=>{
 for(const detailed of [false,true]){
  const base=substrateShader(detailed,false),trial=substrateShader(detailed,true);
  assert.ok(!base.includes(mosaicWGSL));
  assert.ok(trial.includes(mosaicWGSL));
  assert.deepEqual(trial.match(/textureSampleGrad\([\w]+/g),base.match(/textureSampleGrad\([\w]+/g));
  assert.match(trial,/uniforms.substrateReady\*dry\*margin/);
  assert.match(trial,/1\.-whiteStone/);
  assert.match(trial,/grainRoughness/);
 }
 assert.match(cutStripWGSL,/textureSampleGrad\(field_gravel/);
 assert.doesNotMatch(cutStripWGSL,/textureSample\(|dpdx|dpdy/);
});

test('M8 imagery and mesh trials switch independently of forest and M2 controls',()=>{
 assert.equal(trialSuffix(['--terrain-m8']),'&terrainM8=1');
 assert.equal(trialSuffix(['--m8-ortho']),'&m8ortho=1');
 assert.equal(trialSuffix(['--terrain-m2','--terrain-m8','--m8-ortho']),'&terrainM2=1&terrainM8=1&m8ortho=1');
});
