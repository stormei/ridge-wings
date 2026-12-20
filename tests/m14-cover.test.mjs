import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {setTimeout as sleep} from 'node:timers/promises';
import {createRegionalCover} from '../src/scenery/vegetation/regional-cover.js';
import {worldCoverGrid,WORLD_COVER_CLASSES} from '../src/scenery/vegetation/worldcover.js';
const origin={lat:62.235,lon:8.245278};
const fetchTile=async path=>new Response(await readFile('public'+path));
const settle=async stream=>{
  for(let i=0;i<1000&&stream.stats.pending;i++)await sleep(5);
  assert.equal(stream.stats.pending,0);
};
test('all 269 regional cover tiles match their record and decode to fixed length',async()=>{
  const folder='public/vegetation/region/';
  const {tiles}=JSON.parse(await readFile(folder+'index.json'));
  for(let i=8;i<=24;i++)for(let j=240;j<=256;j++){
    if(i<12&&j>=252)continue;
    const id=i+'_'+j,data=await readFile(folder+id+'.bin');
    assert.equal(createHash('sha256').update(data).digest('hex'),tiles[id]);
    assert.equal(inflateSync(data).length,1125000);
  }
});
test('native launch mask wins, 200 km coverage stays bounded and cold samples refresh',async()=>{
  const stream=createRegionalCover(origin,()=>95,{fetchTile});
  for(const [x,z] of [[0,0],[200000,0],[0,-200000],[0,200000],[-200000,0]]){
    stream.update(x,z);
    assert.equal(stream.sample(x,z),x||z?0:95);
    await settle(stream);
    assert.ok(stream.stats.inBounds);
    assert.ok(stream.stats.tiles>0&&stream.stats.tiles<=9);
    assert.equal(stream.stats.failed,0);
    if(x===-200000)assert.equal(stream.sample(x,z),0); // Offshore no-data.
    else assert.ok(stream.sample(x,z)>0);
  }
  assert.equal(stream.stats.revision,4);
  stream.update(400000,0);
  assert.equal(stream.stats.tiles,0);
  assert.equal(stream.stats.inBounds,false);
  stream.dispose();
});
test('regional grid agrees with independent native Oppdal cells at homogeneous sites',async()=>{
  const stream=createRegionalCover(origin,()=>0,{fetchTile});
  const {west,north,width,height}=worldCoverGrid('oppdal');
  const data=inflateSync(await readFile('public/vegetation/worldcover/oppdal.bin'));
  const sample=i=>WORLD_COVER_CLASSES[(data[i>>1]>>((i&1)*4))&15];
  const east=i=>((west+i+.5)/12000-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180);
  const south=j=>(origin.lat-(north-j-.5)/12000)*111320;
  stream.update(east(width/2),south(height/2));
  await settle(stream);
  let checked=0;
  for(let j=0;j<height;j+=46)for(let i=0;i<width;i+=68){
    const start=i+j*width,code=sample(start);
    if([1,2,3,width,width+1,width+2,width+3].every(k=>sample(start+k)===code)){
      assert.equal(stream.sample(east(i),south(j)),code);checked++;
    }
  }
  assert.ok(checked>1000);
  stream.dispose();
});
test('failed cover reads back off, retry and never resurrect disposed resources',async()=>{
  let fail=true;
  const stream=createRegionalCover(origin,()=>0,{fetchTile:path=>fail?new Response(null,{status:503}):fetchTile(path)});
  stream.update(100000,0);await settle(stream);
  assert.ok(stream.stats.failed>0);
  fail=false;
  stream.update(100000,0,performance.now()+11000);
  await settle(stream);
  assert.ok(stream.stats.tiles>0);
  stream.update(-100000,0);
  stream.dispose();
  await settle(stream);
  assert.equal(stream.stats.bytes,0);
});
