import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blendShowcaseCloudHorizon,SHOWCASE_CLOUD_RANGE} from '../src/showcase/showcase-cloud-horizon.js';
test('horizon patch supports installed cloud shader and preserves premultiplied alpha',()=>{
 const source=readFileSync(new URL('../node_modules/@takram/three-clouds/src/shaders/clouds.frag',import.meta.url),'utf8');
 const result=blendShowcaseCloudHorizon(source);
 assert.ok(result.indexOf('precision highp float;')<result.indexOf('uniform vec3 showcaseCloudHorizon;'));
 assert.ok(result.includes('showcaseCloudHorizon*color.a'));
 assert.ok(result.includes('if(frontDepth>0.0)'));
 assert.ok(result.includes('smoothstep(65000.0,100000.0,frontDepth)'));
 assert.equal(SHOWCASE_CLOUD_RANGE,100000);
 assert.equal((result.match(/outputColor = color;/g)||[]).length,1);
});
test('shader changes fail loudly instead of silently dropping horizon blending',()=>{
 assert.throws(()=>blendShowcaseCloudHorizon('void main(){}'),/Cloud output changed/);
 assert.throws(()=>blendShowcaseCloudHorizon('outputColor = color;'),/Cloud precision declaration changed/);
});
