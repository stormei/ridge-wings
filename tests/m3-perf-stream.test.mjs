import test from 'node:test';
import assert from 'node:assert/strict';
import {withParentImagery} from '../src/scenery/terrain/terrain-departure.js';
import {createTerrainStream} from '../src/scenery/terrain/terrain-stream.js';

const tileBytes=256*256*4;
function fixture(capacity){
 let live=0;
 const stream=createTerrainStream({
  decodedBudget:capacity*tileBytes,
  async load(url){
   live++;
   return {url,width:256,height:256,closed:false,close(){
    assert.equal(this.closed,false,'bitmap closed twice');
    this.closed=true;
    live--;
   }};
  }
 });
 return {stream,get live(){return live;}};
}

test('sustained demand churn explicitly releases every evicted bitmap',async()=>{
 const f=fixture(192);
 for(let i=0;i<10000;i+=20){
  await Promise.all(Array.from({length:20},(_,n)=>f.stream.withImage(i+n,image=>{
   assert.equal(image.url,i+n);
   assert.equal(image.closed,false);
  })));
  assert.equal(f.live,Math.min(i+20,192));
 }
 assert.equal(f.stream.stats.closed,9808);
 f.stream.dispose();
 assert.equal(f.live,0);
});

test('readers survive eviction before resume, async readback and disposal',async()=>{
 const f=fixture(1);
 const gate=Promise.withResolvers();
 let held;
 const first=f.stream.withImage('a',async image=>{
  held=image;
  await gate.promise;
  assert.equal(image.closed,false);
  throw new Error('draw failed');
 });
 const shared=f.stream.withImage('a',image=>{
  assert.equal(image,held);
  assert.equal(image.closed,false);
 });
 const next=f.stream.withImage('b',image=>{
  f.stream.dispose();
  assert.equal(image.closed,false);
 });
 await Promise.all([shared,next]);
 assert.equal(f.live,1);
 gate.resolve();
 await assert.rejects(first,/draw failed/);
 assert.equal(f.live,0);
 await assert.rejects(f.stream.withImage('c',()=>{}),{name:'AbortError'});
});

test('uncached demand closes after read, legacy load retains its bitmap on eviction',async()=>{
 const f=fixture(0);
 await f.stream.withImage('a',image=>assert.equal(image.closed,false));
 assert.equal(f.live,0);
 const g=fixture(1);
 await g.stream.withImage('a',()=>{});
 const legacy=await g.stream.load('a');
 await g.stream.withImage('b',()=>{});
 assert.equal(legacy.closed,false);
 legacy.close();
 g.stream.dispose();
 assert.equal(g.live,0);
});

test('a fallback crop holds the parent through draw and releases on failure',async()=>{
 const f=fixture(0);
 const levels=[];
 const read=async(level,x,y,draw)=>{
  levels.push(level);
  if(level===17)throw new Error('404');
  return f.stream.withImage([level,x,y].join('/'),draw);
 };
 const context={drawImage(image,...args){
  assert.equal(image.closed,false);
  assert.equal(image.url,'16/26/16');
  assert.deepEqual(args,[192,64,64,64,512,0,256,256]);
  throw new Error('blit failed');
 }};
 await assert.rejects(withParentImagery(context,read,18,107,65,512,0),/blit failed/);
 assert.deepEqual(levels,[17,16]);
 assert.equal(f.live,0);
 f.stream.dispose();
});
