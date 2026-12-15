import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleHeightGrid,regionalTileIds,createNorwayTerrain} from '../src/scenery/terrain/norway-terrain.js';
const grid=(east=0,south=0)=>({east,south,size:2,span:10,step:10,data:new Uint16Array([1100,1200,1300,1400])});
test('height decoding uses shared edge nodes and bilinear MSL interpolation',()=>{
 assert.equal(sampleHeightGrid(grid(),5,5),25);
 assert.equal(sampleHeightGrid(grid(),10,10),40);
 assert.equal(sampleHeightGrid(grid(),-1,0),null);
 const invalid=grid();invalid.data[3]=65535;assert.equal(sampleHeightGrid(invalid,5,5),null);
});
test('regional loading covers flight directions, clips bounds and stays bounded',()=>{
 for(const [x,y] of [[0,0],[120000,0],[-120000,0],[0,120000],[0,-120000]]){
  const ids=regionalTileIds(x,y);assert.ok(ids.includes(`${Math.floor(x/20000)}_${Math.floor(y/20000)}`));
  assert.ok(ids.length<=16);
  for(const id of ids)for(const coordinate of id.split('_').map(Number))assert.ok(coordinate>=-7&&coordinate<=6);
 }
 assert.equal(regionalTileIds(200000,200000).length,0);
});
test('local overview is available before detail, with precise tiles overriding it',async()=>{
 const calls=[];const terrain=createNorwayTerrain('voss',{
  fetchManifest:async()=>({site:'voss',version:1,overview:{...grid(),file:'overview'},detail:{...grid(),east:1000,south:1000,file:'detail'},tiles:[{...grid(),id:'0_0',file:'tile'}]}),
  loadGrid:async(url)=>{calls.push(url);return url.endsWith('tile')?new Uint16Array([1500,1500,1500,1500]):grid().data;}
 });
 await terrain.init();assert.equal(terrain.sample(5,5,99),25);
 await terrain.ensure(0,0);assert.equal(terrain.sample(5,5,99),50);
 const count=calls.length;await terrain.ensure(0,0);assert.equal(calls.length,count);
 assert.equal(terrain.sample(99999,99999,99),99);
 assert.equal(createNorwayTerrain('bjorli'),null);
});
test('cross-country travel loads new detail and evicts distant terrain',async()=>{
 const tiles=[];for(let y=-7;y<7;y++)for(let x=-7;x<7;x++)tiles.push({id:`${x}_${y}`,east:x*20000,south:y*20000,span:20000,step:20000,size:2,file:`${x}_${y}`});
 const terrain=createNorwayTerrain('voss',{maxTiles:16,
  fetchManifest:async()=>({site:'voss',version:1,tiles,overview:{east:-140000,south:-140000,span:280000,step:280000,size:2,file:'overview'},detail:{...grid(),east:900000,file:'detail'}}),
  loadGrid:async()=>new Uint16Array([2000,2000,2000,2000])});
 await terrain.init();
 for(const east of [0,20000,60000,100000,120000,-120000]){
  await terrain.ensure(east,0);assert.equal(terrain.sample(east+1,1,null),100);assert.ok(terrain.tileCount<=16);
 }
});
