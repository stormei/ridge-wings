import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group} from 'three';
import {createHabitat,isMappedVegetationExclusion,STRIDE,SAMPLES,GRAVEL,LITTER} from '../src/scenery/vegetation/habitat.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-land-cover.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {isBjorliApronArea} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';

const location={icao:'ENLB',elevationM:583,treelineM:1080,lat:62.235,lon:8.245278};
const base={location,cinematicTrees:true,settings:{},sampleHeight:()=>0,worldCover:()=>10};
function sample(options={},ground=true,tx=-10,tz=9,split=false){
  const {generate}=createHabitat({...base,...options});
  const tile={tx,tz,mappedRejected:0,classifierRejected:0};
  if(split)Array.from(generate(tile,835,ground));
  Array.from(generate(tile,SAMPLES,ground));
  const rows=[];
  for(let i=0;i<tile.data.length;i+=STRIDE)rows.push(tile.data.subarray(i,i+STRIDE));
  return rows;
}

test('groups of juveniles and scrub share mature positions, inventory vetoes and deterministic ranks',()=>{
  const stock={sr16:()=>1|(36<<2)|(51<<9)|(48<<16)};
  const reference=sample({...stock,cinematicTrees:false},false,9,9);
  const trees=sample(stock,false,9,9);
  assert.deepEqual(trees,sample(stock,false,9,9,true));
  assert.equal(trees.length,reference.length);
  let shrubs=0,young=0;
  for(const [i,row] of trees.entries()){
    const old=reference[i];
    assert.deepEqual(row.subarray(0,3),old.subarray(0,3));
    assert.equal(row[11],old[11]);
    if(row[6]===5)shrubs++;
    else if(row[3]<old[3]*.6)young++;
    else assert.deepEqual(row,old);
  }
  assert.ok(shrubs>0&&young>0&&shrubs+young<trees.length*.3);
  assert.equal(sample({sr16:()=>1<<24},false,9,9).length,0);
});

test('above the tree limit heath and short grass continue on moss, with water, development and crops excluded',()=>{
  const alpine={sampleHeight:()=>560,worldCover:()=>100};
  const heath=sample(alpine);
  assert.ok(heath.some(a=>a[6]===6)&&heath.some(a=>a[6]===7));
  assert.ok(heath.every(a=>a[6]>=6&&a[6]!==LITTER));
  assert.equal(sample({sampleHeight:alpine.sampleHeight},false).length,0);
  assert.equal(sample({sampleHeight:()=>818}).length,0);
  assert.equal(sample({...alpine,cinematicTrees:false}).length,0);
  assert.equal(sample({...alpine,studioOnly:true}).length,0);
  for(const code of [40,50,70,80,90,95])assert.equal(sample({worldCover:()=>code}).length,0);
  for(const veto of [{isExcluded:()=>true},{isWater:()=>true},{sampleLandClass:()=>4}]){
    assert.equal(sample({...alpine,...veto}).length,0);
  }
});

test('forest edge receives sparse tufts and stones with no trees on bare cells or intrusions on the strip',async()=>{
  const worldCover=await loadWorldCover(location,{fetchTile:async url=>new Response(await readFile(new URL('../public'+url,import.meta.url)))});
  const source={worldCover,sampleLandClass:bjorliLandClassAt};
  const patch=sample(source,true,2,4);
  const bare=patch.filter(([x,,z])=>worldCover(x,z)===60);
  assert.ok(bare.some(row=>row[6]===7)&&bare.some(row=>row[6]===GRAVEL));
  assert.ok(bare.every(row=>row[6]===7||row[6]===GRAVEL));
  assert.equal(sample({worldCover:()=>60},false).length,0);
  const heading=BJORLI_RUNWAY.headingDeg*Math.PI/180;
  for(let a=-3;a<=3;a++)for(let b=-2;b<=2;b++){
    for(const [x,,z] of sample(source,true,a,b)){
      assert.ok(!isMappedVegetationExclusion(x,z,worldCover(x,z))&&!isBjorliApronArea(x,z));
      const dx=x-BJORLI_RUNWAY.centerX,dz=z-BJORLI_RUNWAY.centerZ;
      assert.ok(Math.abs(dx*Math.sin(heading)-dz*Math.cos(heading))>=433||
        Math.abs(dx*Math.cos(heading)+dz*Math.sin(heading))>=10);
    }
  }
});

test('grass, gravel and leaf groups share the existing terrain-aligned instancing layout',()=>{
  const root=new Group();
  const batches=createForestBatches(root,[{userData:{cinematicTrees:true}}]);
  const rows=sample({sampleHeight:(x,z)=>.11*x+.03*z});
  batches.a.begin();
  for(const kind of [7,GRAVEL,LITTER]){
    const data=rows.find(row=>row[6]===kind);
    assert.ok(data&&data[3]>0&&data[4]>0);
    assert.ok(Math.abs(data[8]-.11)<1e-6&&Math.abs(data[9]-.03)<1e-6);
    batches.a.add(0,data,0);
  }
  const stats={batches:0,treeTriangles:0};
  batches.a.display(true,stats);
  assert.equal(stats.batches,3);
  for(const {geometry} of root.children){
    assert.ok(geometry.isInstancedBufferGeometry&&geometry.instanceCount===1);
    assert.ok(geometry.index.count/3<=45);
    assert.ok(geometry.attributes.part.array.every(v=>v===3));
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  }
  batches.dispose();
});

test('close grass is fixed to its 16 m cell and respects water, roads and runway exclusions',()=>{
 function grass(opts={}){
  const {generate}=createHabitat({...base,worldCover:()=>30,...opts});
  const tile={tx:-40,tz:36,meadow:true,mappedRejected:0,classifierRejected:0};
  Array.from(generate(tile,SAMPLES,true));
  return tile.data;
 }
 const tuft=grass();
 assert.ok(tuft.length>STRIDE*100);
 assert.deepEqual(grass(),tuft);
 for(let i=0;i<tuft.length;i+=STRIDE){
  assert.equal(tuft[i+6],7);
  assert.ok(tuft[i]>=-640&&tuft[i]<-624&&tuft[i+2]>=576&&tuft[i+2]<592);
 }
 for(const opts of [{isWater:()=>true},{worldCover:()=>50},{isExcluded:()=>true}]){
  assert.equal(grass(opts).length,0);
 }
});
