import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {createRegionalElevation,expandRegionalHeight} from '../src/scenery/terrain/regional-elevation.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';

const airport={lat:62.235,lon:8.245278};
const file=(x,y)=>'public/terrain/bjorli-regional/'+x+'-'+y+'.png';
test('NHM pack covers every z10 horizon anchor across 200 km cardinal and diagonal offsets',()=>{
 for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
  const {x,y}=fractionalTile(airport.lat-i*10000/111320,airport.lon+j*10000/(111320*Math.cos(airport.lat*Math.PI/180)),10);
  for(const u of [-5,5])for(const v of [-5,5])assert.ok(existsSync(file(Math.floor(x)+u,Math.floor(y)+v)));
 }
 const {out}=decodeRgbPng(readFileSync(file(535,284)));
 const p=(51*256+116)*3;
 assert.ok(Math.abs(out[p]*256+out[p+1]+out[p+2]/256-32768-583)<10);
 const west=decodeRgbPng(readFileSync(file(534,284))).out;
 for(let row=0;row<256;row++){
  const offset=row*768;
  assert.deepEqual(out.subarray(offset,offset+3),west.subarray(offset+765,offset+768));
 }
});

test('network fallback subdivides NHM with identical shared edges and retains relief',async()=>{
 const data=new Uint8ClampedArray(256*256*4);
 for(let i=0;i<data.length;i+=4)data.set([128,(i/4)%256,0,255],i);
 const r=createRegionalElevation({airport,cache:new Map(),imageData:async url=>{
  if(url===('/'+file(535,284).slice(7)))return data;
  throw Error('offline');
 }});
 const a=await r.read(13,535*8,284*8);
 const b=expandRegionalHeight(data,13,535*8+1,284*8);
 assert.equal(a[255*4+1],31);assert.equal(a[255*4+2],224);
 assert.deepEqual(a.slice(1020,1024),b.slice(0,4));
 assert.equal(r.stats.expanded,1);
 await assert.rejects(r.read(13,20,21),/offline/);
});

test('moving horizon retains previous meshes through failures, retries and releases on teardown',async()=>{
 const fixed='10/535/284',data=new Uint8Array(4),cache=new Map([[fixed,data]]);
 let loads=0,retired=0,fail=false;
 const r=createRegionalElevation({airport,cache,imageData:async()=>data,loadTerrainTile:async(x,y,z)=>{
  if(fail)throw Error('failed');
  cache.set([z,x,y].join('/'),data);
  loads++;
  return {removeFromParent(){},geometry:{dispose(){retired++;}}};
 }});
 r.start();
 await r.update(0,0);assert.equal(loads,120);
 await r.update(1,1);assert.equal(loads,120);
 fail=true;
 await r.update(200000,0);assert.equal(retired,0);
 await r.update(-200000,0);assert.ok(cache.size<=293);
 fail=false;
 await r.update(-200000,0);assert.equal(r.stats.moving,146);
 assert.ok(retired>0);
 await Promise.all([r.update(70000,0),r.update(0,-200000)]);
 assert.equal(r.stats.moving,146);
 const inFlight=r.update(0,200000);r.dispose();await inFlight;
 assert.deepEqual([...cache.keys()],[fixed]);
 assert.equal(loads,retired);
});
