import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {CoastMask} from '../src/scenery/water/gameplay-coast-mask.js';
import test from 'node:test';import assert from 'node:assert/strict';import {createShorelineMaskArray} from '../src/scenery/water/shoreline-mask-array.js';
test('neighbouring masks remain available without aircraft selection or reupload',()=>{
 const masks=createShorelineMaskArray();
 const slot=(red,x)=>({loaded:{value:1},texture:{value:new CoastMask(new Uint8Array(16).fill(red),4,4)},bounds:{value:new Vector4(x,0,100,100)}});
 const a=slot(20,0),b=slot(80,100);
 assert.equal(masks.update([a,b]),true);
 assert.equal(masks.texture.image.data[0],20);assert.equal(masks.texture.image.data[16],80);
 assert.deepEqual(masks.ready.slice(0,2),[1,1]);assert.equal(masks.bounds[1].x,100);
 assert.equal(masks.update([a,b]),false);
 a.loaded.value=0;a.texture.value.dispose();
 assert.equal(masks.update([a,b]),false);assert.equal(masks.ready[0],1);
 assert.equal(masks.texture.image.data[0],20,'retain previous data during streaming');
 masks.dispose();b.texture.value.dispose();
});
