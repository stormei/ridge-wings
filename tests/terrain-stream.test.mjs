import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {createTerrainStream,incomingTerrainTiles} from '../src/scenery/terrain/terrain-stream.js';

const airport={lat:62.235,lon:8.245278};
const urlFor=(z,x,y)=>[z,x,y].join('/');
function tileXY(lat,lon,zoom){
 const scale=2**zoom;
 return {x:Math.floor((lon+180)/360*scale),y:Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*scale)};
}
const settings={airport,urlFor,tileXY};
function ring(zoom,count=8){
 const {x,y}=tileXY(airport.lat,airport.lon,zoom),step=Math.floor(count/4);
 return {startX:Math.round(x/step)*step-count/2,startY:Math.round(y/step)*step-count/2,
  zoom,heightZoom:zoom>=16?13:12,count,mesh:{visible:true}};
}
const near=ring(18);
const east={x:0,z:0,vx:30,vz:0,rings:[near]};
const west={...east,vx:-30};
const tileSize=256*256*4;
const image=()=>({width:256,height:256,close(){this.closed=true;}});
function deferred(concurrency,departureConcurrency){
 const calls=[];
 const stream=createTerrainStream({...settings,concurrency,departureConcurrency,load(url,signal,speculative){
  return new Promise((resolve,reject)=>calls.push({url,signal,speculative,resolve,reject}));
 }});
 return {calls,stream};
}

test('departure slots drain without cancelling tiles before returning to the flight limit',async()=>{
 const {calls,stream}=deferred(2,4);
 const jobs=Array.from({length:7},(_,i)=>stream.load('tile'+i));
 assert.equal(calls.length,4);
 stream.finishDeparture();
 for(let i=0;i<jobs.length;i++){
  assert.equal(calls[i].signal.aborted,false);
  calls[i].resolve(image());
  await jobs[i];
  assert.equal(calls.length,Math.min(7,Math.max(4,i+3)));
 }
 assert.equal(stream.stats.active,0);
 stream.dispose();
});

test('ground track predicts only incoming strips in the correct direction and at most 24 tiles',()=>{
 const {startX,startY}=near;
 for(const [flight,minX,minY] of [
  [east,startX+8,startY],[west,startX-2,startY],
  [{...east,vx:0,vz:30},startX,startY+8],[{...east,vx:0,vz:-30},startX,startY-2]
 ]){
  const requested=incomingTerrainTiles(flight,settings);
  assert.equal(requested.size,16);
  for(const url of requested){
   const [zoom,x,y]=url.split('/').map(Number);
   assert.equal(zoom,18);
   assert.ok(x>=minX&&x<minX+(flight.vx?2:8));
   assert.ok(y>=minY&&y<minY+(flight.vz?2:8));
  }
 }
 const layers=[near,ring(17),ring(16,10),ring(15),ring(14,12),ring(13,12),ring(12,10)];
 const wide=incomingTerrainTiles({...east,rings:layers},settings);
 assert.equal(wide.size,24);
 assert.equal(new Set([...wide].map(url=>url.split('/')[0])).size,2);
 assert.equal(incomingTerrainTiles({...east,vx:0},settings).size,0);
 assert.equal(incomingTerrainTiles({...east,vx:NaN},settings).size,0);
 assert.equal(incomingTerrainTiles({...east,rings:[{...near,mesh:{visible:false}},{}]},settings).size,0);
 assert.equal(incomingTerrainTiles(east,{...settings,seconds:0}).size,0);
});

test('a turn cancels stale lookahead and excludes promoted images from cancellation',async()=>{
 const {calls,stream}=deferred(4);
 stream.predict(east);
 assert.equal(calls.length,2);
 const demand=stream.load(calls[0].url);
 assert.equal(demand,stream.load(calls[0].url));
 stream.predict(west);
 assert.equal(calls[0].signal.aborted,false);
 assert.equal(calls[1].signal.aborted,true);
 assert.equal(calls[2].speculative,true);
 const stale=image(),used=image();
 calls[1].resolve(stale); // Codec finished after the abort.
 calls[0].resolve(used);
 assert.equal(await demand,used);
 assert.equal(stale.closed,true);
 assert.equal(stream.stats.promoted,1);
 assert.equal(stream.stats.cancelled,1);
 assert.equal(stream.stats.decoded,1);
 assert.equal(stream.stats.active,2);
 stream.predict({...east,vx:0});
 assert.ok(calls.slice(2).every(r=>r.signal.aborted));
 stream.dispose();
 assert.equal(used.closed,true);
});

test('foreground preemption waits for an aborted slot and stale completion cannot remove renewed demand',async()=>{
 const {calls,stream}=deferred(2);
 stream.predict(east);
 const second=stream.load('required'),first=stream.load(calls[0].url);
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.signal.aborted));
 assert.equal(stream.stats.active,2);
 calls[1].reject(calls[1].signal.reason);
 await flush();
 assert.equal(calls[2].url,'required');
 calls[0].resolve(image());
 await flush();
 assert.equal(calls[3].url,calls[0].url);
 assert.equal(first,stream.load(calls[0].url));
 assert.ok(!calls[2].speculative&&!calls[3].speculative);
 const wanted=image();
 calls[2].resolve(image());
 calls[3].resolve(wanted);
 await second;
 assert.equal(await first,wanted);
 stream.dispose();
});

test('decoded LRU charges actual dimensions and protects the most recent demand',async()=>{
 const loads=[];
 const stream=createTerrainStream({decodedBudget:tileSize*3,load:async url=>{
  loads.push(url);
  return {...image(),width:url==='wide'?512:256};
 }});
 await stream.load('old');
 await stream.load('active');
 await stream.load('old');
 await stream.load('wide');
 assert.equal(stream.stats.decodedBytes,tileSize*3);
 assert.equal(stream.stats.evictions,1);
 await stream.load('old');
 await stream.load('active');
 assert.deepEqual(loads,['old','active','wide','active']);
 assert.equal(stream.stats.hits,2);
 assert.equal(stream.stats.decodedBytes,tileSize*2);
 stream.dispose();
});

test('unused predictions stay within their own byte budget and become ordinary demand hits',async()=>{
 const calls=[];
 const stream=createTerrainStream({...settings,prefetchBudget:tileSize*3,load:async (url,signal,speculative)=>{
  calls.push({url,speculative});
  return image();
 }});
 stream.predict(east);
 await flush();
 assert.equal(stream.stats.prefetched,3);
 assert.equal(stream.stats.unusedBytes,tileSize*3);
 await stream.load(calls[0].url);
 assert.equal(stream.stats.prefetchHits,1);
 assert.equal(stream.stats.unused,2);
 stream.predict(west);
 await flush();
 assert.equal(stream.stats.unused,3);
 assert.equal(stream.stats.unusedEvictions,2);
 await stream.load(calls[0].url);
 assert.equal(calls.length,6);
 assert.ok(calls.every(c=>c.speculative));
 stream.dispose();
});

test('misses do not stall forecast or poison demand, and a failed demand can retry',async()=>{
 const failures=new Set();
 const stream=createTerrainStream({...settings,load:async (url,signal,speculative)=>{
  if(speculative||!failures.has(url)){
   if(!speculative)failures.add(url);
   throw Error('Missing');
  }
  return image();
 }});
 stream.predict(east);
 await flush();
 stream.predict(east);
 await flush();
 assert.equal(stream.stats.failedPrefetch,16);
 assert.equal(stream.stats.active,0);
 const [url]=incomingTerrainTiles(east,settings);
 await assert.rejects(stream.load(url),/Missing/);
 assert.equal((await stream.load(url)).width,256);
 stream.dispose();
});

test('queued and running jobs reject on disposal, including a late decode',async()=>{
 const {calls,stream}=deferred(1);
 const a=stream.load('a'),b=stream.load('b');
 stream.dispose();
 await assert.rejects(a,{name:'AbortError'});
 await assert.rejects(b,{name:'AbortError'});
 await assert.rejects(stream.load('c'),{name:'AbortError'});
 const late=image();
 calls[0].resolve(late);
 await flush();
 assert.equal(late.closed,true);
 assert.equal(calls.length,1);
 assert.equal(stream.stats.active,0);
 assert.equal(stream.stats.decodedBytes,0);
});

test('detail budget never evicts permanent base, active boundary samples or incoming terrain',()=>{
 const stream=createTerrainStream({heightBudget:2});
 const cache=new Map(['10/1/2','11/1/2','12/50/50','13/55/55','13/8/7','13/8/8','13/9/9']
  .map(key=>[key,new Uint8Array(1)]));
 const current={zoom:16,heightZoom:13,count:8,startX:64,startY:64};
 stream.trimHeights(cache,[current,{loading:true}]);
 assert.equal(cache.size,7);
 stream.trimHeights(cache,[current]);
 assert.deepEqual([...cache.keys()],['10/1/2','11/1/2','13/8/7','13/8/8','13/9/9']);
 assert.equal(stream.stats.heightBytes,3);
 assert.equal(stream.stats.heightEvictions,2);
 stream.trimHeights(cache,[]);
 assert.equal(cache.size,4);
 assert.equal(stream.stats.heightBytes,2);
 stream.dispose();
});

test('a newer unused forecast yields to demanded imagery under decoded bitmap pressure',async()=>{
 const stream=createTerrainStream({...settings,decodedBudget:2*tileSize,prefetchBudget:tileSize,load:async()=>image()});
 const active=await stream.load('current');
 stream.predict(east);
 await flush();
 assert.equal(stream.stats.unused,1);
 await stream.load('next');
 assert.equal(await stream.load('current'),active);
 assert.equal(stream.stats.unusedEvictions,1);
 stream.dispose();
});

test('a full demanded cache retains an incoming strip across repeated predictions',async()=>{
 const stream=createTerrainStream({...settings,load:async()=>image()});
 const capacity=48*1024*1024/tileSize;
 for(let i=0;i<capacity;i++)await stream.load('demand'+i);
 const strip=incomingTerrainTiles(east,settings);
 assert.equal(strip.size,16);
 for(let poll=0;poll<5;poll++){
  stream.predict(east);
  await flush();
  assert.equal(stream.stats.decoded,capacity);
  assert.equal(stream.stats.unused,strip.size);
  assert.equal(stream.stats.prefetched,strip.size);
  assert.equal(stream.stats.unusedEvictions,0);
 }
 stream.dispose();
});
