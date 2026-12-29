import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {createRegionalSettlement,nearbyTiles} from '../src/scenery/regional-settlement.js';

const read=name=>readFileSync(new URL('../public/scenery/m23/'+name,import.meta.url));
const manifest=JSON.parse(read('manifest.json'));
const site={lat:62.235,lon:8.245278};

test('M23 regional pack has unique building owners and complete road tile lookup',t=>{
 const ids=new Set(),quadrants=new Set();
 let inside=0,insideKm=0;
 let roads=0,km=0;
 assert.deepEqual([manifest.lat,manifest.lon,manifest.span,manifest.radius],[site.lat,site.lon,2000,54000]);
 for(const [key,record] of Object.entries(manifest.tiles)){
  const buf=read(key+'.json.gz');
  assert.equal(buf.length,record.bytes);
  assert.equal(createHash('sha256').update(buf).digest('hex'),record.sha256);
  const data=JSON.parse(gunzipSync(buf));
  assert.equal(data.roads.length,record.roads);
  assert.equal(data.buildings.length,record.buildings);
  const [i,j]=key.split('_').map(Number);
  const x=(i+.5)*2000,z=(j+.5)*2000;
  if(Math.hypot(x,z)<=50000){
   const window=nearbyTiles(x,z,manifest.tiles);
   assert.ok(window.includes(key)&&window.length<=25);
   if(data.buildings.length&&data.roads.length&&Math.hypot(x,z)>30000)
    quadrants.add([Math.sign(x),Math.sign(z)].join());
  }
  for(const b of data.buildings){
   assert.ok(!ids.has(b.id)&&b.h>0&&b.p.length>=3);
   assert.ok(b.p.every(p=>p.every(Number.isFinite)));
   // Polygon centroid in the local frame. Tile ownership uses the centroid,
   // even for concave footprints crossing the edge of the 50 km disk.
   let a=0,cx=0,cz=0;
   for(let k=0;k<b.p.length;k++){
    const [x,z]=b.p[k],[u,v]=b.p[(k+1)%b.p.length],cross=x*v-u*z;
    a+=cross;cx+=(x+u)*cross;cz+=(z+v)*cross;
   }
   if(Math.hypot(cx/(3*a),cz/(3*a))<=50000)inside++;
   ids.add(b.id);
  }
  for(const [a,b,c,d,w] of data.roads){
   assert.equal(Math.floor((a+c)/4000)+'_'+Math.floor((b+d)/4000),key);
   const length=Math.hypot(c-a,d-b);
   assert.ok(length>0&&length<81&&w>0);
   if(Math.hypot(a+c,b+d)<=100000)insideKm+=length/1000;
   roads++;km+=length/1000;
  }
 }
 assert.equal(quadrants.size,4);
 assert.deepEqual([inside,Math.round(insideKm)],[20927,2943]);
 t.diagnostic(JSON.stringify({buildings:ids.size,roads,km,inside,insideKm}));
});

const flat=new THREE.PlaneGeometry(1,1);
for(let i=0;i<4;i++)flat.attributes.position.setY(i,0);
const ring={bounds:{minX:-60000,maxX:60000,minZ:-60000,maxZ:60000},segments:1,mesh:new THREE.Mesh(flat)};
const wait=()=>new Promise(resolve=>setImmediate(resolve));
test('M23 follows terrain revisions, excludes trees and evicts on a jump',async()=>{
 const scene=new THREE.Scene(),here={x:100,z:100};
 const tiles={'0_0':{},'22_0':{}};
 let stats,revision=0;
 const streamer=createRegionalSettlement({scene,site,rings:[ring],revision:()=>revision,onStats:v=>stats=v,
  load:async file=>file==='manifest.json'?{tiles}:{
   buildings:[{id:55,h:5,roof:'gabled',p:[[0,0],[0,10],[10,10],[10,0]]}],roads:[[20,20,80,20,6,0]]}});
 for(let i=0;i<4;i++){streamer.update(here);await wait();}
 assert.equal(stats.buildings,1);assert.equal(stats.roads,1);
 assert.ok(streamer.isExcluded(5,5)&&streamer.isExcluded(40,20)&&!streamer.isExcluded(100,100));
 const group=scene.children[0];
 const parts=[...group.children,...group.buildingParts];
 assert.equal(parts.length,2);
 const before=parts.map(m=>m.geometry.attributes.position.getY(0));
 for(let i=0;i<4;i++)flat.attributes.position.setY(i,10);
 revision++;streamer.update(here);
 parts.forEach((m,i)=>assert.ok(Math.abs(m.geometry.attributes.position.getY(0)-before[i]-10)<.001));
 streamer.update({x:45000,z:0});assert.equal(group.children.length,0);assert.equal(group.buildingParts.length,0);
 assert.equal(stats.evicted,1);
 streamer.dispose();await wait();
 assert.equal(scene.children.length,0);
});

test('M23 cancels stale downloads, caps concurrency and ignores late completions',async()=>{
 const requests=[],scene=new THREE.Scene();
 const tiles={'0_0':{},'1_0':{},'2_0':{},'1_1':{},'20_0':{}};
 let stats;
 const stream=createRegionalSettlement({scene,site,rings:[ring],revision:()=>0,onStats:s=>stats=s,
  load:(file,signal)=>file==='manifest.json'?{tiles}:new Promise(resolve=>requests.push({file,signal,resolve}))});
 const start={x:0,z:0},end={x:41000,z:0};
 stream.update(start);await wait();stream.update(start);
 assert.equal(requests.length,3);
 stream.update(end);
 for(const req of requests){
  assert.ok(req.signal.aborted);
  req.resolve({roads:[],buildings:[]});
 }
 await wait();stream.update(end);
 assert.equal(stats.resident,0);
 assert.equal(requests[3].file,'20_0.json.gz');
 requests[3].resolve({roads:[[41000,0,41000,30,5,0]],buildings:[]});
 await wait();stream.update(end);
 assert.equal(stats.roads,1);assert.equal(stats.loads,1);assert.equal(stats.failed,0);
 stream.dispose();
});
