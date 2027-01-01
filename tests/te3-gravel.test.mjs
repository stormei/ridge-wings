import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {buildShore,shorelineCells} from '../src/scenery/bjorli/shore-details.js';
import {carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {bankGravel} from '../src/scenery/bjorli/te3-gravel.js';

function deposit(ground,px=-150,pz=-240){
 const batch=()=>({indices:[],alpha:[],positions:[],vertex(x,y,z){return this.positions.push([x,y,z])-1;}});
 const gravel=batch(),fans=batch();
 for(let seed=1;seed<=18;seed++){
  bankGravel(gravel,fans,ground,{seed,nx:0,nz:1,step:2.7},px,pz,0,1,.94,3.5);
 }
 const copy=({positions,indices,alpha})=>({positions,indices,alpha});
 return [copy(gravel),copy(fans)];
}

test('M3 talus spans the ledge and toe, with soft buried bar edges and no exposed off-grid chips',()=>{
 const ground=(x,z)=>.65*(z+240);
 const [gravel,fans]=deposit(ground);
 assert.deepEqual(deposit(ground),[gravel,fans]);
 assert.ok(gravel.positions.some(([x,y,z])=>y>1.5&&y>ground(x,z)));
 assert.ok(gravel.positions.some(([x,y,z])=>y<.3&&y>ground(x,z)));
 assert.ok(fans.alpha.some(a=>a>.6));
 for(let i=0;i<fans.positions.length;i++){
  const [x,y,z]=fans.positions[i];
  assert.ok(y-ground(x,z)<.19);
  if(i%63<7||i%63>=56||i%7===0||i%7===6){
   assert.ok(y<ground(x,z));
   assert.equal(fans.alpha[i],0);
  }
 }
 for(const [chips,bar] of [deposit(()=>null),deposit(()=>1,0,0)]){
  assert.equal(chips.positions.length,0);
  assert.ok(bar.alpha.every(a=>a===0));
 }
});

test('M3 gravel stays inside the square and keeps the M2 aggregate geometry budget and contact rings',()=>{
 // Match the nearest-metre DTM1 and channel fixture used by M2.
 const {out,width,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm1.png'));
 function ground(x,z){
  if(Math.max(Math.abs(x),Math.abs(z))>=500)return null;
  const i=channels*(Math.floor(x+1000)+width*Math.floor(z+1000));
  return carveRiver(x,z,(out[i]*256+out[i+1]-1000)/10-583,583);
 }
 const m2={vertices:0,triangles:0},m3={...m2};
 for(const cell of shorelineCells().values()){
  if(Math.max(Math.abs(cell.x),Math.abs(cell.z))>548)continue;
  const before=buildShore(cell,ground,583,611,true);
  const after=buildShore(cell,ground,583,611,true,true);
  const contacts=({fans})=>fans.positions.slice(3*fans.fanVertices);
  assert.deepEqual(contacts(after),contacts(before));
  for(const [layout,stats] of [[before,m2],[after,m3]]){
   for(const {positions,indices,colors,uv} of [layout.gravel,layout.fans]){
    stats.vertices+=positions.length/3;
    stats.triangles+=indices.length/3;
    if(stats===m2)continue;
    assert.equal(positions.length,colors.length);
    assert.equal(uv.length*3,positions.length*2);
    assert.ok(positions.every(Number.isFinite)&&colors.every(Number.isFinite));
    assert.ok(indices.every(i=>i>=0&&i*3<positions.length));
   }
  }
  function outside({positions}){
   const result=[];
   for(let i=0;i<positions.length;i+=3){
    if(Math.max(Math.abs(positions[i]),Math.abs(positions[i+2]))>=500)result.push(...positions.slice(i,i+3));
   }
   return result;
  }
  for(const name of ['gravel','fans'])assert.deepEqual(outside(after[name]),outside(before[name]));
 }
 assert.ok(m3.vertices>0&&m3.vertices<m2.vertices);
 assert.ok(m3.triangles>0&&m3.triangles<m2.triangles);
});
