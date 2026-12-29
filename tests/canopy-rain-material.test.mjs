import test from 'node:test';import assert from 'node:assert/strict';
import {Vector2 as SourceVector2} from '@babylonjs/core/Maths/math.vector.js';
import * as sample from './fixtures/render-source.mjs';
import {createCanopyCues} from '../src/rendering/cockpit/canopy-cues.js';
test('rain samples the existing opaque capture and shared resizing viewport',()=>{
 const transmission={color:sample.imageMap(),depth:sample.imageMap({width:2,height:2}),size:new SourceVector2(2,2)};
 const m=createCanopyCues({transmission});
 assert.equal(m.uniforms.uRainScene.value,transmission.color);
 assert.equal(m.uniforms.uRainDepth.value,transmission.depth);
 transmission.size.set(1200,800);assert.equal(m.uniforms.uRainViewport.value.x,1200);
 assert.equal(m.uniforms.uRainTransmission.value,true);assert.equal(m.uniforms.uRain.value,0);
 assert.equal(m.depthWrite,false);m.dispose();
});
test('rain refraction is depth guarded and uses individual birth cells rather than scrolling phases',()=>{
 const m=createCanopyCues({});
 assert.equal(m.uniforms.uRainTransmission.value,false);
 assert.ok(m.fragmentShader.includes('texture2D(uRainDepth,refractedUV)'));
 assert.ok(m.fragmentShader.includes('rainHeight(vUv,uvFlow)'));
 assert.ok(!m.fragmentShader.includes('uv-velocity*phase'));
 m.dispose();
});
