import test from 'node:test';
import assert from 'node:assert/strict';
import {blendGameplayCloudHorizon} from '../src/rendering/clouds/gameplay-cloud-horizon.js';
test('gameplay cloud haze uses depth and premultiplied colour, not screen height',()=>{
 const shader=blendGameplayCloudHorizon('precision highp float;\nvoid main(){outputColor = color;}');
 assert.ok(shader.includes('frontDepth*gameplayFogDensity'));
 assert.ok(shader.includes('gameplayCloudHorizon*color.a'));
 assert.ok(shader.includes('gameplayCloudRange*0.72'));
 assert.ok(shader.includes('normalize(cameraPosition),rayDirection'));
 assert.ok(shader.includes('smoothstep(9000.0,22000.0,frontDepth)'));
 assert.ok(!shader.includes('gl_FragCoord'));
 assert.equal((shader.match(/outputColor = color;/g)||[]).length,1);
});
test('unexpected upstream shader fails loudly',()=>{
 assert.throws(()=>blendGameplayCloudHorizon('void main(){}'));
});
