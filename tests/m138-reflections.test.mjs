import test from 'node:test';
import assert from 'node:assert/strict';
import {waterFragment} from '../src/rendering/babylon/water.js';
import {riverReflectionWGSL,reflectionMipWGSL} from '../src/rendering/babylon/river-reflection.js';

test('distorted lake and river UVs filter before divergent sampling without a second capture',()=>{
 for(const shader of [waterFragment(true,true,true,true,true),waterFragment(false,true,true,true),riverReflectionWGSL]){
  assert.ok(shader.includes(reflectionMipWGSL));
  const filter=shader.lastIndexOf('reflectionMip(uv,');
  const gate=shader===riverReflectionWGSL?'if(abs(p.y-plane.x)':'if(weight>0.)';
  assert.ok(filter>0&&filter<shader.lastIndexOf(gate));
  assert.equal(shader.match(/textureSampleLevel\(landscapeMap,/g).length,1);
 }
 assert.doesNotMatch(waterFragment(true,true,true,false),/reflectionMip/);
});
