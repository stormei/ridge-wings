import test from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainStream} from '../src/scenery/terrain/terrain-stream.js';

test('continuous overlapping moves can evict cold heights without losing resident, incoming or focus tiles',()=>{
 const stream=createTerrainStream({heightBudget:4});
 const ring={zoom:13,heightZoom:13,startX:10,startY:10,count:2,loading:true};
 const focus={zoom:14,heightZoom:13,count:2};
 const cache=new Map();
 const add=key=>cache.set(key,new Uint8Array(1));
 add('11/0/0');add('13/10/10');add('13/5/5');
 stream.beginHeightUpdate(focus,10,10);
 for(let x=100;x<1100;x++){
  stream.beginHeightUpdate(ring,x,10);
  add('13/'+x+'/10');
  stream.trimHeights(cache,[ring]);
  for(const key of ['11/0/0','13/10/10','13/5/5','13/'+x+'/10'])assert(cache.has(key));
  assert.ok(stream.stats.heightBytes<=4);
  stream.endHeightUpdate(ring);
 }
 assert.equal(stream.stats.heightEvictions,998);
 stream.endHeightUpdate(focus);
 assert.equal(stream.stats.heightUpdates,0);
 stream.dispose();
});

test('shared DEM jobs publish once, retry failures and ignore late teardown results',async()=>{
 const stream=createTerrainStream({}),cache=new Map();
 const load=read=>stream.loadHeight(cache,'12/1/1',read);
 const failed=load(()=>{throw Error('temporary');});
 assert.equal(load(()=>42),failed);
 await assert.rejects(failed,/temporary/);
 assert.equal(stream.stats.heightRequests,0);
 await load(()=>5);
 await load(()=>6);
 assert.equal(cache.get('12/1/1'),5);
 assert.equal(stream.stats.heightJoins,1);
 cache.clear();
 const late=load(()=>7);
 stream.dispose();
 await late;
 assert.equal(cache.size,0);
});
