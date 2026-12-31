import assert from 'node:assert/strict';
import test from 'node:test';
import * as sample from './fixtures/render-source.mjs';
import {readFileSync} from 'node:fs';
globalThis.location={search:'?location=bjorli&field79=1'};
const {m79For,applyAsphaltNormal}=await import('../src/scenery/bjorli/m79.js');
const {fieldComparison}=await import('../src/scenery/bjorli/m78.js');
const {fieldBanks}=await import('../src/scenery/bjorli/m79-banks.js');
const {BJORLI_RUNWAY:runway}=await import('../src/scenery/bjorli/bjorli-airfield-layout.js');
const {plantGeometry}=await import('../src/scenery/vegetation/species.js');
const {flora}=await import('../src/flight/bjorli-flora.js');
delete globalThis.location;

test('M79 comparison preserves M78 foundation, named camera and weather',()=>{
 const url='http://localhost/?location=bjorli&view=Approach&cloudMode=m66&field78=1&field79=1';
 const off=fieldComparison(url);
 assert.equal(off.label,'Compare M78');
 assert.equal(fieldComparison(off.href).label,'Compare M79');
 assert.equal(fieldComparison(off.href).href,url);
 assert.ok(m79For('location=bjorli&field79=1'));
 for(const query of ['location=molde','location=bjorli&field78=0','location=bjorli&field77=0','location=bjorli&watereditor','location=bjorli&vegetationeditor'])assert.ok(!m79For(query+'&field79=1'));
});
test('visual banks and access plants stay clear of runway and practice strip',()=>{
 const {geometry:g}=fieldBanks(()=>0);
 const pos=g.attributes.position;
 const a=runway.headingDeg*Math.PI/180;
 assert.equal(pos.count,g.userData.apronLift.length);
 assert.equal(g.attributes.color.itemSize,4);
 assert.equal(g.attributes.color.count,pos.count);
 const cover=g.attributes.color.array.filter((_,i)=>i%4===3);
 assert.ok(cover.some(a=>a===0)&&cover.some(a=>a>0&&a<1)&&cover.some(a=>a===1));
 for(let i=0;i<pos.count;i++){
  const across=Math.abs((pos.getX(i)-runway.centerX)*Math.cos(a)+(pos.getZ(i)-runway.centerZ)*Math.sin(a));
  assert.ok(across>20);
  assert.ok(pos.getY(i)<1);
 }
 assert.ok(g.index.array.every(i=>i<pos.count));
});
test('near conifers have folded branches within a bounded triangle count',()=>{
 for(const kind of [0,1]){
  const g=plantGeometry(kind,0,0,true);
  assert.ok(g.attributes.position.array.every(Number.isFinite));
  assert.ok(g.index.count/3<1200);
  assert.ok(g.attributes.part.array.filter(x=>x===1).length>500);
 }
 assert.ok(flora(847).attributes.position.array.every(Number.isFinite));
});
test('asphalt normal follows the diffuse UV transform and is released',()=>{
 const mat=sample.surface({map:sample.imageMap()});
 mat.map.repeat.set(4,290);
 applyAsphaltNormal(mat,{load:()=>sample.imageMap()});
 assert.deepEqual(mat.normalMap.repeat,mat.map.repeat);
 let released=false;
 mat.normalMap.onDisposeObservable.add(()=>released=true);
 mat.dispose();assert.ok(released);
 for(const file of ['asphalt','asphalt-normal','fir','fir-mask','bark']){
  const jpg=readFileSync('public/textures/m79/'+file+'.jpg');
  assert.equal(jpg.readUInt16BE(0),0xffd8);
 }
});

test('standard Bjorli links get the latest field independently of the rendering flags',async()=>{
 const {fieldSearch}=await import('../src/scenery/bjorli/m77.js');
 const href='http://localhost/?location=bjorli&aircraft=as33me&m77=0&m78=0&m79=0&m81=1';
 assert.ok(m79For(fieldSearch(new URL(href).search)));
 const other=new URL(fieldComparison(href).href);
 assert.equal(other.searchParams.get('field79'),'0');
 for(const key of ['m77','m78','m79','m81'])assert.equal(other.searchParams.get(key),new URL(href).searchParams.get(key));
 assert.ok(!m79For(fieldSearch('?location=molde')));
});
