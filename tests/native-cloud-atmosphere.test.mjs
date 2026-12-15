import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudAerialBlend,blendNativeCloudAtmosphere} from '../src/rendering/clouds/gameplay-cloud-horizon.js';
test('aerial perspective preserves near clouds and follows visibility continuously',()=>{
 for(const d of [0,100,1000,2000])assert.equal(cloudAerialBlend(d,1.4/10000),0);
 const density=1.4/60000;
 assert.ok(cloudAerialBlend(15000,density)<cloudAerialBlend(30000,density));
 assert.ok(cloudAerialBlend(30000,1.4/150000)<cloudAerialBlend(30000,1.4/30000));
 assert.equal(cloudAerialBlend(90000,0),0);
 assert.ok(cloudAerialBlend(90000,density)<=1);
});
test('native atmosphere blends premultiplied colour without erasing cloud opacity',()=>{
 const shader=blendNativeCloudAtmosphere('precision highp float;\nvoid main(){ outputColor = color; }');
 assert.ok(shader.includes('gameplayCloudHorizon*color.a'));
 assert.ok(shader.includes('smoothstep(2000.0,8000.0,frontDepth)'));
 assert.ok(!shader.includes('color*=')&&!shader.includes('color.a='));
 assert.throws(()=>blendNativeCloudAtmosphere('unexpected shader'),/anchors changed/);
});
