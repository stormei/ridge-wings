import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {createTileCache,tileSlot} from '../src/scenery/terrain/terrain-tile-cache.js';

const photo=(z,x,y)=>`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?blankTile=false`;
const elevation=(z,x,y)=>`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

function mock(t,key,value){
 const original=Object.getOwnPropertyDescriptor(globalThis,key);
 Object.defineProperty(globalThis,key,{value,configurable:true});
 t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
}

test('eight image levels and four elevation levels retain a full window each',()=>{
 const slots=new Set();
 for(let z=11;z<=18;z++)for(let x=1069;x<1085;x++)for(let y=567;y<583;y++){
  slots.add(tileSlot(photo(z,x,y)));
  if(z<=14)slots.add(tileSlot(elevation(z,x,y)));
 }
 assert.equal(slots.size,3072);
 for(let i=0;i<100000;i++){
  assert.ok(slots.has(tileSlot(photo(i%24,137000+i,72704))));
  assert.ok(slots.has(tileSlot(elevation(i%24,4281,i))));
 }
});

test('overlapping contexts sharing a slot never read the wrong payload',async t=>{
 const first=photo(18,0,1),second=photo(18,16,1);
 assert.equal(tileSlot(first),tileSlot(second));
 const gate=Promise.withResolvers();
 let row;
 mock(t,'caches',{open:async()=>({
  async put(key,response){
   if(response.headers.get('X-Flightline-Tile')===first)await gate.promise;
   row=response;
  },
  async match(){return row?.clone();}
 })});
 const a=createTileCache(),b=createTileCache();
 const late=a.save(first,new Blob(['A']));
 await b.save(second,new Blob(['B']));
 assert.equal(await a.match(first),undefined);
 assert.equal(await (await b.match(second)).text(),'B');
 gate.resolve();
 await late;
 assert.equal(await (await a.match(first)).text(),'A');
 assert.equal(await b.match(second),undefined);
});

test('bounded writes skip large bodies and recover after blocked quota failures',async t=>{
 const gate=Promise.withResolvers();
 let calls=0;
 mock(t,'caches',{open:async()=>({
  async put(){calls++;await gate.promise;throw Error('quota');},
  async match(){throw Error('unavailable');}
 })});
 const cache=createTileCache();
 assert.equal(await cache.match('x'),undefined);
 await cache.save('large',new Blob([new Uint8Array(131073)]));
 const batch=Array.from({length:80},(_,i)=>cache.save('tile'+i,new Blob(['x'])));
 await yieldTurn();
 assert.equal(calls,32);
 gate.resolve();
 await Promise.all(batch);
 await cache.save('ok',new Blob([new Uint8Array(131072)]));
 assert.equal(calls,33);
});

test('streamed demand repairs corrupt entries, never persists predictions or aborted work',async t=>{
 const shared=new Map(),bounded=new Map();
 const url=photo(18,100,1);
 shared.set(url,new Response('damaged'));
 mock(t,'caches',{open:async name=>{
  const store=name==='flightline-map-tiles-v1'?shared:bounded;
  return {
   async match(key){return store.get(key)?.clone();},
   async put(key,value){store.set(key,value);}
  };
 }});
 let requests=0,closed=0,headers={};
 const {signal}=new AbortController(),cancel=new AbortController();
 mock(t,'fetch',async()=>{requests++;return new Response('valid',{headers});});
 mock(t,'createImageBitmap',async blob=>{
  if(await blob.text()==='damaged')throw Error('bad pixels');
  if(requests===3)cancel.abort();
  return {close(){closed++;}};
 });
 const {decodeTile}=await import('../src/scenery/terrain/terrain-tile-decode.js');
 await decodeTile(url,signal,true);
 await decodeTile(url,signal);
 await yieldTurn();
 assert.equal(requests,2);
 assert.equal(bounded.size,1);
 assert.equal(await shared.get(url).text(),'damaged');
 await decodeTile(url,signal);
 assert.equal(requests,2);
 await assert.rejects(decodeTile(photo(18,101,1),cancel.signal),{name:'AbortError'});
 assert.equal(closed,1);
 headers={'cache-control':'no-store'};
 await decodeTile(photo(18,102,1),signal);
 await yieldTurn();
 assert.equal(bounded.size,1);
});
