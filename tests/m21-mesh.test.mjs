import test from 'node:test';
import assert from 'node:assert/strict';
import {alpineSegments} from '../src/scenery/terrain/alpine-mesh.js';

test('steep incoming terrain refines bounded rings without changing the live mesh',()=>{
 const bounds={minX:-30000,maxX:-27000,minZ:-27000,maxZ:-24000};
 for(const [zoom,segments,limit] of [[18,320,320],[17,128,224],[16,160,288],[15,144,256],[14,320,384],[13,384,384]]){
  const lod=Object.freeze({zoom,segments});
  const next=alpineSegments(lod,bounds,(x,z)=>.5*x+.5*z);
  assert.equal(next,limit);
  assert.equal(alpineSegments({...lod,baseSegments:segments,segments:next},bounds,()=>200),segments);
  assert.equal(alpineSegments({...lod,name:'focus'},bounds,x=>x),segments);
  assert.equal(alpineSegments(lod,bounds,(x,z)=>x===-28500&&z===-25500?500:0),segments);
 }
});
