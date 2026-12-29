import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mirrorSize,selectWater} from '../src/rendering/babylon/lake-mirror.js';
import {waterFragment} from '../src/rendering/babylon/water.js';

test('mirror target stays bounded for desktop and high-DPI output',()=>{
 for(const width of [480,1280,1512,1920,3840,7680]){
  const size=mirrorSize(width);
  assert.equal(size.width/size.height,1.6);
  assert.ok(size.width>=640&&size.width<=1024);
 }
 assert.deepEqual(mirrorSize(1512),{width:960,height:600});
});

test('nearly tied lake levels retain the previous capture until visibility changes',()=>{
 const camera=new PilotCamera(60,1.6,.1,80000);
 camera.position.set(0,120,0);camera.lookAt(0,0,-180);camera.updateMatrixWorld();
 const split=(x,z)=>x<.05*(120+z)?10:11;
 assert.equal(selectWater(camera,split).level,11);
 assert.equal(selectWater(camera,split,null,10).level,10);
 assert.equal(selectWater(camera,()=>11,null,10).level,11);
 assert.equal(selectWater(camera,()=>null,null,10),null);
});

test('detailed optical path samples the signed field and filters the refracted bed',()=>{
 for(const valley of [false,true]){
  const legacy=waterFragment(valley,true,true);
  const shader=waterFragment(valley,true,true,true);
  assert.doesNotMatch(legacy,/detailMap|gradeDepth|reflectedClip/);
  assert.match(shader,/signedM=\(bank.r\*255\.-128.\)\*\.5/);
  assert.match(shader,/shoreM\*mix\(\.105,\.96,steep\)/);
  assert.match(shader,/resolved=shelfMix\*\(1\.-smoothstep\(\.08,\.64,bedSpan\)\)/);
  assert.match(shader,/let cells=bedUV/);
  assert.match(shader,/uniforms.landscapeClip\*vec4f\(\(ray-flatRay\)/);
  assert.equal((shader.match(/: *sampler;/g)||[]).length,(legacy.match(/: *sampler;/g)||[]).length+1);
  assert.doesNotMatch(shader,/undefined|\bNaN\b/);
 }
});
