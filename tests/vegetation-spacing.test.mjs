import test from 'node:test';
import assert from 'node:assert/strict';
import {createHabitat,createVegetationExclusionIndex,STRIDE,SAMPLES} from '../src/scenery/vegetation/habitat.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';

const inventory=()=>3|(36<<2)|(90<<9)|(74<<16);
function habitat(options={}){
 return createHabitat({location:{icao:'ENSM',lat:60.88,elevationM:219},settings:{},
  sr16:inventory,worldCover:()=>10,sampleHeight:()=>0,...options});
}
function sample(layer,x,z,ground=false){
 const data=new Float32Array(STRIDE);
 let count=0,height=0,width=0;
 for(let seed=0;seed<1800;seed++){
  if(layer.plant(data,0,x,z,seed,.2,ground))continue;
  count++;height+=data[3];width+=data[4];
 }
 return {count,height:height/count,width:width/count};
}

test('roads, building footprints and built pixels have a shorter, more open woodland margin',()=>{
 const p=[[0,-30],[24,-30],[24,30],[0,30]];
 for(const extra of [
  {isExcluded:createVegetationExclusionIndex({segments:[[3,-30,3,30,3]]})},
  {isExcluded:createVegetationExclusionIndex({polygons:[p]})},
  {worldCover:x=>x>=0?50:10}
 ]){
  const layer=habitat(extra);
  const open=sample(layer,-6,0),middle=sample(layer,-10,0),inside=sample(layer,-24,0);
  assert.equal(sample(layer,1,0).count,0);
  assert.equal(sample(layer,-2,0).count,0);
  assert.ok(open.count>0&&open.count<middle.count&&middle.count<inside.count);
  assert.ok(open.height<middle.height&&middle.height<inside.height);
  assert.ok(open.width<middle.width&&middle.width<inside.width);
  assert.ok(inside.height>17&&inside.height<19);
  assert.deepEqual(inside,sample(habitat(),-24,0));
  assert.deepEqual(sample(layer,-6,0,true),sample(habitat(),-6,0,true));
 }
});

test('inferred trees thin outside Norway while authored placements retain their scale',()=>{
 const options={location:{icao:'LSZX',lat:47.17,elevationM:416},sr16:undefined,
  isExcluded:(x,z)=>z>=0};
 const layer=habitat(options);
 const interior=sample(layer,100,-90),edge=sample(layer,100,-6);
 assert.ok(edge.count>0&&edge.count<interior.count);
 assert.ok(edge.height<interior.height&&edge.width<interior.width);
 const tree={height:16,species:'pine'},out=new Float32Array(STRIDE);
 assert.equal(layer.plant(out,0,100,-2,1,.1,false,tree),0);
 assert.equal(out[3],16);
 assert.equal(layer.plant(out,0,100,1,1,.1,false,tree),1);
});

test('shared placement samples agree across tile edges, cache reuse and incremental LOD fills',()=>{
 const layer=habitat({isExcluded:(x,z)=>Math.abs(x-256)<5||z>200});
 function tile(tx){return {tx,tz:0,mappedRejected:0,classifierRejected:0};}
 const once=tile(0),split=tile(0);
 Array.from(layer.generate(once,SAMPLES));
 Array.from(layer.generate(split,735));
 for(const tx of [1,-3,6])Array.from(layer.generate(tile(tx),SAMPLES));
 Array.from(layer.generate(split,SAMPLES));
 assert.deepEqual(split,once);
 assert.ok(once.data.length>100*STRIDE);
});

test('a straight mapped edge retains clear stretches and clusters of low brush',()=>{
 const layer=habitat({isExcluded:x=>x>=0});
 const out=new Float32Array(STRIDE);
 const groups=new Set();
 for(let z=-240;z<240;z+=2){
  for(let seed=0;seed<48;seed++){
   assert.notEqual(layer.plant(out,0,-1,z,seed,.1),0);
   if(layer.plant(out,0,-6,z,seed,.1)||out[6]!==5)continue;
   groups.add(Math.floor(z/12));
   assert.ok(out[3]>.35&&out[3]<2.34);
   assert.equal(out[11],Math.fround(.1));
  }
 }
 assert.ok(groups.size>5&&groups.size<40);
});

test('Norwegian sites share a summer palette distinct from the other flights',()=>{
 const palette=icao=>forestMaterials({location:{icao}}).uniforms.palette.value;
 const local=palette('ENSM');
 for(const site of ['VÅGÅ','ENLB','ENML','SHOWCASE'])assert.deepEqual(palette(site),local);
 assert.deepEqual(palette('LSZX'),palette('NZOA'));
 assert.notDeepEqual(palette('LSZX'),local);
 const [spruce,pine,birch]=local;
 assert.ok(spruce.g<pine.g&&pine.g<birch.g);
 assert.ok(spruce.b/spruce.g>pine.b/pine.g);
 assert.ok(birch.g/birch.r>palette('LSZX')[2].g/palette('LSZX')[2].r);
});
