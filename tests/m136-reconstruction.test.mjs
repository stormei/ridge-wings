import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneryResolveShader,supportedHistoryWGSL} from '../src/rendering/babylon/scenery-resolve.js';

test('native and cinematic history require matching individual eye depths',()=>{
 for(const cinematic of [false,true]){
  const shader=sceneryResolveShader(cinematic);
  assert.ok(shader.includes(supportedHistoryWGSL));
  assert.match(shader,/supportedHistory\(prev,metres\*clip.w,dims\)/);
  assert.match(shader,/old,keep\*h.a/);
  assert.ok(shader.indexOf('if(h.a<=0.)')<shader.indexOf('let old=clipReprojected'));
  assert.ok(shader.indexOf('if(all(valid))')<shader.indexOf('textureSampleLevel(lastLandscape'));
  assert.equal(shader.match(/textureLoad\(lastLandscape/g).length,4);
 }
});
