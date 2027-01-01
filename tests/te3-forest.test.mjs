import test from 'node:test';
import assert from 'node:assert/strict';
import {createHabitat,forestBlend,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {createForestGroup,createForestBatches} from '../src/scenery/vegetation/forest-batches.js';

function generate(te3Forest,tx,tz,ground=false,cinematicTrees=true,options={}){
  const habitat=createHabitat({
    location:{icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080},
    settings:{},forestRealism:true,norwegian:true,cinematicTrees,bjorliForest:true,
    te3Forest,understory:true,worldCover:()=>10,sampleHeight:()=>50,...options
  });
  const tile={tx,tz,ground,mappedRejected:0,classifierRejected:0};
  Array.from(habitat.generate(tile,SAMPLES,ground));
  return tile.data;
}

test('ENLB blend is symmetric and regional placements are byte-identical',()=>{
  for(const sign of [-1,1]){
    assert.equal(forestBlend(sign*452,0),1);
    assert.equal(forestBlend(sign*476,0),.5);
    assert.equal(forestBlend(0,sign*500),0);
  }
  for(const ground of [true,false]){
    assert.deepEqual(generate(true,9,0,ground),generate(false,9,0,ground));
    for(const veto of [{isWater:()=>true},{sampleHeight:()=>NaN},{isExcluded:()=>true}]){
      assert.equal(generate(true,0,1,ground,true,veto).length,0);
    }
  }
});

test('stand exposure and crown diameter preserve the SR16 height, species and contact',()=>{
  const inventory={sr16:()=>1|(30<<2)|(70<<9)|(55<<16)};
  const a=generate(false,0,1,false,true,inventory),b=generate(true,0,1,false,true,inventory);
  assert.equal(a.length,b.length);
  let count=0,light=0;
  for(let i=0;i<a.length;i+=STRIDE){
    for(const k of [0,1,2,3,5,6,8,9,10,11])assert.equal(a[i+k],b[i+k]);
    assert.ok(b[i+4]<=a[i+4]);
    if(a[i+6]===0){
      light+=b[i+7]-a[i+7];
      count++;
    }
  }
  assert.ok(count>100&&light/count>.08);
});

test('woodland heather uses existing placements and preserves grass and litter counts',()=>{
  for(const cinematic of [false,true]){
    const a=generate(false,0,-5,true,cinematic),b=generate(true,0,-5,true,cinematic);
    assert.equal(a.length,b.length);
    let taller=0;
    for(let i=0;i<a.length;i+=STRIDE){
      for(const k of [0,1,2,5,6,8,9,10,11])assert.equal(a[i+k],b[i+k]);
      if(a[i+6]===6&&b[i+3]>a[i+3]){
        assert.ok(b[i+3]<=1.051);
        taller++;
      }
    }
    assert.ok(taller>50);
  }
});

function closeTree(kind,te3Forest,x,rank=.5){
  const root=createForestGroup(null);
  const userData={naturalFlora:true,cinematicTrees:true,closeFlora:true,
    foldedSprays:true,detailedFlora:true,te3Forest};
  const {a}=createForestBatches(root,[{userData}],true);
  a.add(0,[x,0,100,14,5,.2,kind,1,0,0,.7,rank],0);
  return root.children[0].geometry.template;
}

test('arched sprays substitute one template within the same near LOD triangle budget',()=>{
  for(const kind of [0,1,2]){
    const old=closeTree(kind,false,10),next=closeTree(kind,true,10);
    assert.equal(old.index.count,next.index.count);
    assert.notDeepEqual(old.attributes.position.array,next.attributes.position.array);
    for(const attribute of ['position','normal']){
      assert.ok(next.attributes[attribute].array.every(Number.isFinite));
      assert.deepEqual(old.attributes[attribute].array,closeTree(kind,true,500).attributes[attribute].array);
      assert.deepEqual(old.attributes[attribute].array,closeTree(kind,true,10,0).attributes[attribute].array);
    }
  }
});
