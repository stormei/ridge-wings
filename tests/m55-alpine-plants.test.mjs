import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {alpineSprays} from '../scripts/m55-sprays.mjs';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {forestFloorGeometry} from '../src/scenery/vegetation/forest-floor.js';

test('the four-channel alpine mask is reproducible, with open edges and rooted foliage',()=>{
  const bytes=inflateSync(readFileSync(new URL('../public/vegetation/sprays-m55.bin',import.meta.url)));
  assert.deepEqual(bytes,Buffer.from(alpineSprays()));
  assert.equal(bytes.length,256*256*4);
  for(let c=0;c<4;c++){
    let covered=0,rooted=0;
    for(let i=c;i<bytes.length;i+=4){
      if(bytes[i]<=52)continue;
      const x=(i>>2)%256,y=i>>10;
      assert.ok(x>0&&x<255&&y>0&&y<255);
      if(y<5)rooted++;
      covered++;
    }
    assert.ok(rooted>0);
    assert.ok(covered/65536>.24&&covered/65536<.45);
  }
});
test('two sedge fans per shrub or heather clump retain their original mesh budget',()=>{
  for(let variant=0;variant<3;variant++)for(const kind of [5,6]){
    const make=on=>plantGeometry(kind,0,variant,true,false,true,true,true,true,on);
    const old=make(false),next=make(true);
    assert.deepEqual(next.index.array,old.index.array);
    const {part,position}=next.attributes;
    assert.equal(part.array.filter(v=>v===1.25).length,8);
    for(let i=0;i<next.index.count;i+=3){
      const ids=next.index.array.slice(i,i+3);
      assert.ok(ids.every(j=>part.getX(j)===part.getX(ids[0])));
    }
    assert.ok(position.array.every(Number.isFinite));
    old.dispose();next.dispose();
  }
});
test('grass blades turn through their knees without changing gravel or litter',()=>{
  for(const kind of [7,8,9])for(let variant=0;variant<3;variant++){
    const old=forestFloorGeometry(kind,variant),next=forestFloorGeometry(kind,variant,true);
    assert.deepEqual(next.index.array,old.index.array);
    const compare=kind===7?assert.notDeepEqual:assert.deepEqual;
    compare(next.attributes.position.array,old.attributes.position.array);
    assert.ok(next.attributes.normal.array.every(Number.isFinite));
    old.dispose();next.dispose();
  }
});
