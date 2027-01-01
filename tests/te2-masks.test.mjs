import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMasks} from '../scripts/te2-masks.mjs';
import {BJORLI_RUNWAY as strip} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {airfieldPoint} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';

const masks=buildMasks();
function cell(x,z){
 const index=4*((Math.floor(z)+500)*1000+Math.floor(x)+500);
 return Array.from(masks.subarray(index,index+4));
}
const occupied=[0,0,0,255],meadow=[0,255,0,0],forest=[255,0,0,0];

test('one-metre ENLB mask starts in the northwest and keeps unmapped ground neutral',()=>{
 assert.ok(masks instanceof Uint8Array);
 assert.equal(masks.length,4_000_000);
 assert.deepEqual(cell(-499.5,-499.5),meadow);
 assert.deepEqual(cell(499.5,499.5),forest);
 assert.deepEqual(cell(0,150),[0,0,0,0]);
 assert.deepEqual(cell(-400,400),forest);
 assert.deepEqual(cell(-200,-400),meadow);
});

test('access follows the actual strip, managed verge, apron, road and structure',()=>{
 const h=strip.headingDeg*Math.PI/180,s=Math.sin(h),c=Math.cos(h);
 const at=(along,across)=>cell(strip.centerX+along*s+across*c,strip.centerZ-along*c+across*s);
 for(const along of [-422,-250,0,422]){
  assert.deepEqual(at(along,0),occupied);
  for(const side of [-1,1]){
   assert.deepEqual(at(along,side*4),occupied);
   assert.deepEqual(at(along,side*8),meadow);
  }
 }
 const apron=airfieldPoint(0,35);
 assert.deepEqual(cell(apron.x,apron.z),occupied);
 assert.deepEqual(cell(108,-451),occupied);
 assert.deepEqual(cell(465,-89),occupied);
});

test('Rauma coverage follows the live shoreline at subpixel scale including crossings',()=>{
 for(const [x,z] of [[-335,-403],[-500,-150],[0,-200],[328,39],[0,0]]){
  let wet=0;
  for(const dx of [.125,.375,.625,.875])for(const dz of [.125,.375,.625,.875]){
   if(channelAt(x+dx,z+dz)?.bank>0)wet++;
  }
  assert.equal(cell(x,z)[2],Math.round(255*wet/16));
 }
 assert.deepEqual(cell(-335,-403),[0,0,143,0]);
 assert.deepEqual(cell(328,39),[0,0,128,255]);
});

test('each class has partial coverage and plants stay off water and infrastructure',()=>{
 const partial=[0,0,0,0];
 for(let i=0;i<masks.length;i+=4){
  for(let j=0;j<4;j++)if(masks[i+j]>0&&masks[i+j]<255)partial[j]++;
  // Up to one byte of independent rounding across three components.
  if(masks[i]+masks[i+1]+Math.max(masks[i+2],masks[i+3])>256)assert.fail('Plant overlap at cell '+i/4);
 }
 assert.ok(partial.every(n=>n>0));
});
