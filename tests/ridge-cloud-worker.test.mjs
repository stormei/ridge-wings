import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {calculateRidgeClouds,terrariumHeight} from '../src/rendering/clouds/ridge-cloud-worker.js';
import {createRidgeCloudClient} from '../src/rendering/clouds/ridge-cloud-client.js';

test('worker ridge equations reproduce synchronous sources without advancing thermal state',()=>{
 const height=(x,z)=>300+260*Math.sin(x/1100)+150*Math.cos(z/1800);
 for(const atmosphere of ['legacy','fair','strong'])for(const windFrom of [45,180,270]){
  const model=createSoaringWeather({height});model.setTime(62);
  model.configure({atmosphere,windFrom,windMps:14,cover:.6,cloudBase:450});
  const p={x:850,y:600,z:350},job=structuredClone(model.ridgeCloudJob(p));
  const before=model.stats().thermalSites;
  const expected=model.ridgeCloudSources(p);
  if(atmosphere==='legacy'&&windFrom===270)assert.ok(expected.length>0);
  assert.deepEqual(calculateRidgeClouds(job,height),expected);
  assert.equal(model.stats().thermalSites,before);
 }
});

test('Terrarium sampler retains MSL offset, bilinear interpolation and missing-tile fallback',()=>{
 const airport={lat:0,lon:0,elevationM:50},pixels=new Uint8ClampedArray(256*256*4);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const h=32768+100+x+y,o=(y*256+x)*4;pixels[o]=Math.floor(h/256);pixels[o+1]=h%256;
 }
 const tiles=new Map([['11/1024/1024',pixels]]);
 assert.equal(terrariumHeight(airport,tiles,0,0),50);
 const x=(.5/2048*360)*111320;
 assert.ok(Math.abs(terrariumHeight(airport,tiles,x,0)-177.5)<1e-7);
 assert.equal(terrariumHeight(airport,new Map(),x,0),0);
});

test('client bounds requests, caches tiles, rejects stale conditions, and falls back on failure',()=>{
 const messages=[],fake={postMessage:m=>messages.push(m),terminate(){this.dead=true;}};
 const tiles=new Map([['11/1/1',new Uint8Array(4)]]),model=createSoaringWeather({height:()=>0});
 model.setTime(1);const p={x:0,y:1500,z:0};
 const client=createRidgeCloudClient({airport:{},tiles,workerFactory:()=>fake});
 assert.deepEqual(client.sources(model,p),[]);client.sources(model,p);
 assert.equal(messages.length,1);assert.equal(messages[0].tiles.length,1);
 fake.onmessage({data:{id:messages[0].id,sources:[{id:'test'}],ms:2}});
 assert.deepEqual(client.sources(model,p),[{id:'test'}]);
 model.setTime(6);assert.deepEqual(client.sources(model,p),[{id:'test'}]);
 assert.equal(messages.length,2);assert.equal(messages[1].tiles.length,0);
 model.configure({windFrom:10});assert.deepEqual(client.sources(model,p),[]);
 fake.onmessage({data:{id:messages[1].id,sources:[{id:'old'}],ms:2}});
 assert.deepEqual(client.sources(model,p),[]);assert.equal(messages.length,3);
 fake.onerror();assert.equal(client.sources(model,p),undefined);assert.equal(client.status.mode,'fallback');
 client.dispose();assert.equal(fake.dead,true);
});

test('worker construction failure uses synchronous fallback',()=>{
 const client=createRidgeCloudClient({airport:{},tiles:new Map(),workerFactory(){throw Error('blocked');}});
 assert.equal(client.sources(null,null),undefined);
});
