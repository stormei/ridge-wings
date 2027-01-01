import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {buildShore,shorelineCells} from '../src/scenery/bjorli/shore-details.js';
import {carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {plantRaumaBank,bankAccess} from '../src/scenery/bjorli/te3-riparian.js';

function stand(ground,x=-150,z=-240){
 const batch=()=>({positions:[],indices:[],vertex(x,y,z){this.positions.push(x,y,z);return this.positions.length/3-1;}});
 const grass=batch(),shrubs=batch();
 for(let seed=1;seed<=12;seed++){
  plantRaumaBank(grass,shrubs,ground,{x,z,nx:0,nz:1,step:2.7,seed},x,z,0,1,0);
 }
 return [grass,shrubs];
}

test('M3 roots avoid missing, submerged, high and protected ground',()=>{
 for(const y of [null,-.4,.01,7])assert.ok(stand(()=>y).every(b=>!b.positions.length));
 assert.ok(bankAccess(0,0));
 assert.ok(stand(()=>1,0,0).every(b=>!b.positions.length));
});

test('M3 willow branches share a raised midrib and secondary shoots start on the main joint',()=>{
 const ground=(x,z)=>.72+.03*(z+240);
 const [grass,shrubs]=stand(ground);
 const {positions:q,indices}=shrubs;
 assert.ok(grass.positions.length>0&&q.length>0);
 assert.deepEqual(stand(ground).map(b=>b.positions),[grass.positions,q]);
 assert.equal(q.length%30,0);
 assert.equal(indices.length/24,q.length/30);
 for(let i=0;i<q.length;i+=30){
  const x=q[i],z=q[i+2],joint=i/3+1;
  assert.ok(!bankAccess(x,z));
  assert.ok(Math.abs(q[i+1]-ground(x,z)+.085)<1e-6);
  assert.ok(q[i+4]>q[i+10]&&q[i+4]>q[i+16]);
  const group=indices.slice(i/30*24,i/30*24+24);
  assert.ok(group.every(j=>j>=i/3&&j<i/3+10));
  assert.ok(group.slice(0,18).includes(joint)&&group.slice(18).includes(joint));
 }
 // Each curved sedge fan tapers to an individual growing tip.
 assert.equal(grass.indices.length/6,grass.positions.length/12);
 for(let i=0;i<grass.positions.length;i+=12){
  const p=grass.positions;
  assert.ok(p[i+10]>p[i+1]);
  const k=i/3;
  assert.deepEqual(grass.indices.slice(i/2,i/2+6),[k,k+1,k+2,k+2,k+1,k+3]);
 }
});

test('M3 leaves the lake unchanged and reduces the ENLB vegetation budget',()=>{
 const cells=[...shorelineCells().values()];
 const lake=cells.find(c=>Math.abs(c.x-6798)<=48&&Math.abs(c.z-774)<=48);
 const slope=(x,z)=>28+(774-z)*.22;
 assert.deepEqual(buildShore(lake,slope,583,611,true,true),buildShore(lake,slope,583,611,true));
 // Nearest metre without surface morphing, as in the M2 mineral fixture.
 const {out,width,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm1.png'));
 function ground(x,z){
  if(Math.max(Math.abs(x),Math.abs(z))>=500)return null;
  const i=channels*(Math.floor(x+1000)+width*Math.floor(z+1000));
  return carveRiver(x,z,(out[i]*256+out[i+1]-1000)/10-583,583);
 }
 const baseline={vertices:0,triangles:0},trial={...baseline};
 for(const cell of cells){
  if(Math.max(Math.abs(cell.x),Math.abs(cell.z))>548)continue;
  const before=buildShore(cell,ground,583,611,true);
  const after=buildShore(cell,ground,583,611,true,true);
  assert.deepEqual(Object.keys(after),Object.keys(before));
  for(const [layout,stats] of [[before,baseline],[after,trial]]){
   for(const {positions,colors,indices,uv} of [layout.grass,layout.shrubs]){
    stats.vertices+=positions.length/3;
    stats.triangles+=indices.length/3;
    assert.equal(positions.length,colors.length);
    assert.equal(uv.length*3,positions.length*2);
    assert.ok(positions.every(Number.isFinite)&&colors.every(Number.isFinite));
    assert.ok(indices.every(i=>i>=0&&i*3<positions.length));
   }
  }
 }
 assert.ok(trial.vertices>0&&trial.vertices<baseline.vertices);
 assert.ok(trial.triangles>0&&trial.triangles<baseline.triangles);
});
