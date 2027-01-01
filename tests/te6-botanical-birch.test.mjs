import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';

const tree=decodeBotanical(inflateSync(readFileSync(
 new URL('../public/vegetation/botanical-models.bin',import.meta.url))));

// Integrate both windings, before alpha test, over two orthogonal
// projections in normalized width × height. This measures submitted
// foliage area, not union area, leaf density or hardware timings.
function projectedArea(mesh){
 const {position:p,part}=mesh.attributes;
 const index=mesh.index.array;
 let area=0;
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2];
  if(!part.getX(a))continue;
  const dy=p.getY(b)-p.getY(a),ey=p.getY(c)-p.getY(a);
  for(const axis of ['getX','getZ']){
   const dx=p[axis](b)-p[axis](a),ex=p[axis](c)-p[axis](a);
   area+=.5*Math.abs(dx*ey-ex*dy);
  }
 }
 return area/2;
}

test('birch and its two proxies retain full sprays without filling the old crown envelope',()=>{
 // te41 averaged 4.64–5.01 near and 0.85–1.09 middle.
 // Guard against both inflated cards and wholesale loss of foliage.
 for(const kind of [2,3,4]){
  let near=0,middle=0;
  for(let form=0;form<4;form++){
   const sprays=tree(kind,0,form),lobes=tree(kind,1,form);
   const leaves=sprays.attributes.part.array.filter(part=>part>0);
   assert.equal(leaves.length,14*5*9*6);
   near+=projectedArea(sprays)/4;
   middle+=projectedArea(lobes)/4;
  }
  assert.ok(near>1.5&&near<2.5,'near foliage area '+near);
  assert.ok(middle>.5&&middle<.83,'middle foliage area '+middle);
 }
});
