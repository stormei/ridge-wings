import test from 'node:test';
import assert from 'node:assert/strict';
import {createHabitat,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {plantGeometry} from '../src/scenery/vegetation/species.js';

function patch({cover=60,slope=.7,ground=true,split=false,...options}={}){
 const habitat=createHabitat({
  location:{icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080},
  settings:{},norwegian:true,forestRealism:true,understory:true,rockPlants:true,
  sampleHeight:x=>slope*(x-3072),worldCover:()=>cover,...options
 });
 const tile={tx:ground?48:12,tz:ground?-352:-88,mappedRejected:0,classifierRejected:0};
 if(split)Array.from(habitat.generate(tile,512,ground));
 Array.from(habitat.generate(tile,SAMPLES,ground));
 return tile.data;
}
function count(data,kind){
 let n=0;
 for(let i=6;i<data.length;i+=STRIDE)if(data[i]===kind)n++;
 return n;
}
test('rocky ground only admits patchy low heather, stable across incremental streaming',()=>{
 for(const cover of [60,100]){
  const data=patch({cover});
  assert.deepEqual(data,patch({cover,split:true}));
  assert.ok(data.length>0&&data.length<STRIDE*SAMPLES*.14);
  assert.equal(count(data,6),data.length/STRIDE);
  for(let i=0;i<data.length;i+=STRIDE){
   assert.ok(data[i+3]>0&&data[i+3]<=1.05);
   assert.ok(Math.abs(data[i+8]-.7)<.0001);
  }
  assert.equal(patch({cover,ground:false}).length,0);
 }
});
test('flat rock, walls, water, roads, high summits and the old profile stay clear',()=>{
 for(const options of [{slope:0},{slope:2},{isWater:()=>true},{isExcluded:()=>true},
  {sampleLandClass:()=>4},{sampleHeight:x=>960+.7*(x-3072)},{rockPlants:false},{cover:80}]){
  assert.equal(patch(options).length,0);
 }
});
test('steep woodland shelves can carry low scrub without placing tall trees on cliffs',()=>{
 const data=patch({ground:false,cover:10,slope:1.05});
 assert.ok(count(data,5)>0);
 assert.equal(count(data,5),data.length/STRIDE);
 assert.equal(patch({ground:false,cover:10,slope:1.05,rockPlants:false}).length,0);
 assert.equal(patch({ground:false,cover:10,slope:1.05,sr16:()=>1|(30<<2)|(70<<9)|(55<<16)}).length,0);
});
test('three rooted plant variants use bounded indexed geometry with valid normals',()=>{
 for(const [kind,level,faces] of [[5,0,98],[5,1,30],[6,0,24]]){
  const variants=new Set();
  for(let variant=0;variant<3;variant++){
   const mesh=plantGeometry(kind,level,variant,false,true,true,true);
   const {position,normal,part}=mesh.attributes;
   assert.equal(mesh.index.count,faces*3);
   assert.ok(Math.max(...mesh.index.array)<position.count);
   assert.equal(part.count,position.count);
   assert.ok(mesh.boundingBox.min.y<0&&mesh.boundingBox.max.y>.55);
   assert.ok(mesh.boundingBox.max.z-mesh.boundingBox.min.z>.3);
   for(let i=0;i<normal.count;i++){
    assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.001);
   }
   variants.add(position.array.join(','));
   mesh.dispose();
  }
  assert.equal(variants.size,3);
 }
});

test('the heath inspection height can zoom smoothly below the normal Explorer limit',async()=>{
 const {zoomCamera}=await import('../src/ui/scenery-review/explorer-camera.js');
 const state={agl:6};
 zoomCamera(state,-500,3);
 assert.equal(state.agl,3);
 zoomCamera(state,50,3);
 assert.ok(state.agl>3&&state.agl<4);
});
