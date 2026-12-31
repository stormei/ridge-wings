import test from 'node:test';
import assert from 'node:assert/strict';
import {forestWeight,valleyTree,crownSpread} from '../src/scenery/bjorli/bjorli-forest.js';
import {createHabitat,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';

function generate(tx,tz,bjorliForest,extra={},split=false){
 const habitat=createHabitat({location:{icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080},
  settings:{},forestRealism:true,norwegian:true,cinematicTrees:true,bjorliForest,
  worldCover:()=>10,sampleHeight:()=>50,...extra});
 const tile={tx,tz,mappedRejected:0,classifierRejected:0};
 if(split)Array.from(habitat.generate(tile,256));
 Array.from(habitat.generate(tile,SAMPLES));
 return tile.data;
}

test('full square including corners and seamless falloff outside',()=>{
 for(let x=-5000;x<=5000;x+=100)for(let z=-5000;z<=5000;z+=100)assert.equal(forestWeight(x,z),1);
 assert.equal(forestWeight(-5300,1200),.5);
 assert.equal(forestWeight(0,5600),0);
 assert.deepEqual(generate(-24,2,true),generate(-24,2,false));
});

test('pine and birch fallback with local spruce and mountain birch',()=>{
 assert.equal(valleyTree(.33,.5,.4,0,.2),1);
 assert.equal(valleyTree(.7,.5,.4,0,.2),2);
 assert.equal(valleyTree(.33,.9,.8,0,.2),0);
 assert.equal(valleyTree(.3,.9,.8,.6,.2),3);
 assert.ok(crownSpread(3,.5,.35,.8)>crownSpread(0,.5,.35,.8));
 assert.deepEqual(generate(5,-6,true),generate(5,-6,true,{},true));
});

test('SR16 species and heights survive at all four corners, clearances remain empty',()=>{
 for(const tx of [-19,18])for(const tz of [-19,18]){
  const inventory={sr16:()=>2|(30<<2)|(70<<9)|(55<<16)};
  const old=generate(tx,tz,false,inventory),data=generate(tx,tz,true,inventory);
  assert.ok(data.length>100*STRIDE);
  assert.equal(data.length,old.length);
  let changed=0;
  for(let i=0;i<data.length;i+=STRIDE){
   for(const k of [0,1,2,3,5,6,8,9,10,11])assert.equal(data[i+k],old[i+k]);
   if(data[i+4]!==old[i+4])changed++;
  }
  assert.ok(changed>100);
 }
 for(const veto of [{isWater:()=>true},{isExcluded:()=>true},{worldCover:()=>30},{sampleHeight:()=>700}]){
  assert.equal(generate(5,-6,true,veto).length,0);
 }
});

test('local 16 m inventory samples across the full square retain their dominant groups',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {SITE}=await import('../src/scenery/vegetation/viewer-terrain.js');
 const {loadSR16,decodeSR16}=await import('../src/scenery/vegetation/sr16.js');
 const sr16=await loadSR16(SITE,{fetchTile:async url=>new Response(await readFile(new URL('../public'+url,import.meta.url)))});
 const counts=[0,0,0,0,0],wooded=new Set();
 for(let x=-4992;x<5000;x+=16)for(let z=-4992;z<5000;z+=16){
  const cell=decodeSR16(sr16(x,z));
  counts[cell.harvest?4:cell.group]++;
  if(cell.group)wooded.add(Math.floor((x+5000)/1000)+10*Math.floor((z+5000)/1000));
 }
 // Groups describe dominant cover at sample points, not individual stems.
 assert.deepEqual(counts,[199943,5901,72445,108937,3399]);
 assert.equal(wooded.size,79);
 for(const [x,z] of [[-6,0],[16,5],[-4,6],[5,-5]]){
  const before=generate(x,z,false,{sr16}),after=generate(x,z,true,{sr16});
  assert.equal(before.length,after.length);
  for(let i=0;i<before.length;i+=STRIDE){
   assert.equal(before[i],after[i]);
   assert.equal(before[i+2],after[i+2]);
   if(sr16(before[i],before[i+2]))assert.equal(before[i+6],after[i+6]);
  }
 }
});
