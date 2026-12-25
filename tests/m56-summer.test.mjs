import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {summerAtlas} from '../scripts/m56-summer.mjs';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {forestFloorGeometry} from '../src/scenery/vegetation/forest-floor.js';
import {createHabitat,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';

test('summer atlas reproduces three distinct mask sets and a separate bark tile',()=>{
  const bytes=inflateSync(readFileSync(new URL('../public/vegetation/sprays-m56.bin',import.meta.url)));
  assert.equal(bytes.length,512*512*4);
  assert.deepEqual(bytes,Buffer.from(summerAtlas()));
  const tiles=Array.from({length:4},(_,i)=>Buffer.concat(Array.from({length:256},(_,y)=>{
    const base=((i>>1)*256+y)*2048+(i%2)*1024;
    return bytes.subarray(base,base+1024);
  })));
  assert.deepEqual(tiles[0],inflateSync(readFileSync(new URL('../public/vegetation/sprays-m55.bin',import.meta.url))));
  for(const [i,t] of tiles.entries()){
    for(const other of tiles.slice(0,i))assert.ok(!t.equals(other));
  }
});

test('summer templates retain triangle counts and each triangle has one stable mask',()=>{
  for(let kind=0;kind<8;kind++)for(let v=0;v<3;v++){
    const make=summer=>kind===7?forestFloorGeometry(kind,v,true,summer):
      plantGeometry(kind,0,v,true,false,true,true,true,true,true,summer);
    const old=make(false),next=make(true);
    assert.equal(next.index.count,old.index.count);
    assert.ok(next.attributes.position.count<=old.attributes.position.count);
    const part=next.attributes.part.array,idx=next.index.array;
    for(let j=0;j<idx.length;j+=3){
      assert.equal(part[idx[j]],part[idx[j+1]]);
      assert.equal(part[idx[j]],part[idx[j+2]]);
    }
    if(kind<7)assert.equal(new Set(part.filter(x=>x>=1&&x<1.125)).size,3);
    else assert.equal(part.filter(x=>x===1.25).length,12);
    old.dispose();next.dispose();
  }
});

function meadow(summer,options={}){
  const habitat=createHabitat({
    location:{icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080},
    settings:{},norwegian:true,forestRealism:true,cinematicTrees:true,rockPlants:true,summer,
    sampleHeight:x=>1.07*(x-3072),worldCover:()=>20,...options
  });
  const tile={tx:192,tz:-1408,meadow:true,mappedRejected:0,classifierRejected:0};
  Array.from(habitat.generate(tile,Math.ceil(SAMPLES*.43),true));
  return tile.data;
}
test('meadow infill uses eligible shrub shelves and respects terrain exclusions',()=>{
  const plants=meadow(true);
  assert.ok(plants.length>meadow(false).length);
  assert.deepEqual(plants,meadow(true));
  for(let i=6;i<plants.length;i+=STRIDE)assert.equal(plants[i],7);
  for(const options of [{isWater:()=>true},{isExcluded:()=>true},{worldCover:()=>80},
    {sampleLandClass:()=>4},{sampleHeight:x=>2*(x-3072)},{worldCover:()=>60,sampleHeight:x=>2*(x-3072)}]){
    assert.equal(meadow(true,options).length,0);
  }
});

test('standard atmosphere uses compact tufts on sparse rock without photo samples',()=>{
  const plants=meadow(true,{worldCover:()=>60,cinematicTrees:false,understory:true});
  assert.ok(plants.length>0);
  for(let i=6;i<plants.length;i+=STRIDE)assert.equal(plants[i],7);
  for(let v=0;v<3;v++){
    const compact=forestFloorGeometry(7,v,true,true,true);
    const prior=plantGeometry(7,0,v,false,true,true,true,true,true,true);
    assert.ok(compact.index.count<=prior.index.count);
    assert.equal(compact.attributes.part.array.filter(x=>x===1.25).length,18);
    compact.dispose();prior.dispose();
  }
});
