import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {roadNetwork,deckHeight} from '../src/scenery/norwegian-roads.js';
import {visitCars} from '../src/scenery/road-traffic.js';

test('M25 pack covers the expanded disk with valid roads, bridges and settlement owners',t=>{
 const read=name=>readFileSync(new URL('../public/scenery/m25/'+name,import.meta.url));
 const pack=JSON.parse(read('manifest.json'));
 assert.equal(pack.radius,109000);
 const quadrants=new Set(),bridges=new Set(),ids=new Set();
 let metres=0,traffic=0,marked=0,buildings=0;
 for(const [key,meta] of Object.entries(pack.tiles)){
  const bytes=read(key+'.json.gz');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.sha256);
  const data=JSON.parse(gunzipSync(bytes));
  assert.equal(data.roads.length,meta.roads);
  assert.equal(data.buildings.length,meta.buildings);
  for(const b of data.buildings){
   assert.ok(!ids.has(b.id)&&b.p.length>=3&&b.h>0);
   ids.add(b.id);
   if(Math.hypot(...b.p[0])<=105000)buildings++;
  }
  for(const [x,z,u,v,w,kind,s,speed,seed,a,b,deck] of data.roads){
   assert.equal(Math.floor((x+u)/4000)+'_'+Math.floor((z+v)/4000),key);
   const length=Math.hypot(u-x,v-z),distance=Math.hypot(x+u,z+v)/2;
   assert.ok(length>0&&length<81&&w>0&&kind>=0&&kind<=4&&s>=0&&seed>=0&&Math.abs(a)<=1&&Math.abs(b)<=1);
   if(distance>105000)continue;
   metres+=length;
   if(kind>=2)marked+=length;
   if(speed){
    traffic+=length;
    if(distance>=100000)quadrants.add(Math.sign(x)+','+Math.sign(z));
   }
   if(deck){
    assert.ok(deck.length===6&&deck[5]>0&&deck[4]<=s&&s+length<deck[4]+deck[5]+.2);
    bridges.add(deck.join());
   }
  }
 }
 t.diagnostic(JSON.stringify({metres,traffic,marked,bridges:bridges.size,buildings}));
 assert.equal(quadrants.size,4);
 assert.ok(bridges.size>100&&marked>1000000&&traffic>1000000&&buildings>100000);
});

test('M25 bridge deck and right-lane traffic cross independent tile seams continuously',()=>{
 const deck=[1950,0,2050,0,0,100];
 const ground=(x,z)=>Math.abs(x-2000)<40?-20:10;
 const make=(x,s,speed=20)=>{
  const g=roadNetwork([[x,0,x+50,0,8,3,s,speed,0,0,0,deck]]);
  g.align(ground);
  return g;
 };
 const a=make(1950,0),b=make(2000,50);
 assert.ok(a.structures&&b.structures);
 assert.equal(deckHeight(deck,50,ground),14.2);
 for(const g of [a,b])for(const mesh of [g.structures,g.surface]){
  for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite));
 }
 function cars(time,tiles=[a,b]){
  const result=[];
  for(const g of tiles)visitCars(g,{x:2000,z:0},time,(...v)=>result.push(v));
  return result;
 }
 const [before]=cars(2.49),[after]=cars(2.51);
 assert.ok(before[0]<2000&&after[0]>2000&&after[0]-before[0]<.41);
 assert.ok(after[2]>0&&after[1]>14&&before[6]===after[6]);
 assert.equal(cars(2.5).length,1);
 assert.ok(cars(10)[0][2]<0);
 assert.equal(cars(10,[make(1950,0,-20),make(2000,50,-20)]).length,0);
 a.align(()=>30);
 assert.ok(a.surface.attributes.position.getY(0)>30);
});

test('M25 deck clears high banks and avoids reupload on unchanged terrain',()=>{
 const g=roadNetwork([[0,0,40,0,8,3,0,17,7,0,0,[0,0,40,0,0,40]]]);
 const bank=(x,z)=>x<6&&z>2?4:0;
 g.align(bank);
 const p=g.surface.attributes.position,version=p.version;
 assert.ok(p.getY(0)>4&&p.getY(0)===p.getY(1));
 g.align(bank);
 assert.equal(p.version,version);
 g.align(()=>0);
 assert.ok(p.getY(0)<1&&p.version>version);
});

test('verge geometry follows the solved road, skips junctions and excludes bridges',async()=>{
 const {roadsideLayout}=await import('../src/scenery/roadside.js');
 const ground=(x,z)=>x*.02+z*.05;
 const network=roadNetwork([[0,0,100,0,8,3,0,20,7,0,0]]);
 network.align(ground);
 const eye={x:50,z:0};
 const [edge,tufts]=roadsideLayout([{network}],eye,ground,(x,z)=>x>40&&x<60);
 for(const mesh of [edge,tufts]){
  assert.ok(mesh.index.count>0);
  assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
  for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite));
  const p=mesh.attributes.position;
  for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(p.getZ(i))>=4);
   assert.ok(Math.abs(p.getX(i)-50)>6);
  }
 }
 const deck=roadNetwork([[0,0,100,0,8,3,0,20,7,0,0,[0,0,100,0,0,100]]]);
 deck.align(ground);
 assert.deepEqual(roadsideLayout([{network:deck}],eye,ground,()=>false),[null,null]);
 assert.deepEqual(roadsideLayout([{network}],{x:701,z:0},ground,()=>false),[null,null]);
});
