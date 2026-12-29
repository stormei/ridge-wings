import {linear} from '../src/scenery/airfield/ground.js';
import test from 'node:test';import assert from 'node:assert/strict';import {modelBounds} from './molde-model-bounds.mjs';
import data from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
test('mapped city geometry is finite, bounded and batched',()=>{
 for(const b of data.buildings){const f=cityFrame(b,{lat:62.745594,lon:7.267617}),m=buildCityLandmark(b,f);let vertices=0,meshes=0;
  m.traverse(o=>{if(!o.geometry)return;meshes++;vertices+=o.geometry.attributes.position.count;assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));});
  assert.ok(vertices<80000,b.name);assert.ok(meshes>0&&meshes<=10,b.name);
  const bounds=modelBounds(m);assert.ok(bounds.max.y<50&&bounds.min.y>=-.001,b.name);
 }
});
test('Hatlelia and Brunvoll retain actual mapped extents',()=>{
 const hat=cityFrame(data.buildings[0],{lat:62.745594,lon:7.267617});assert.ok(hat.size.x>150&&hat.size.x<160);
 const bridge=data.buildings.find(b=>b.kind==='skybridge');assert.equal(bridge.id,730652403);assert.ok(bridge.geometry.length>20);
});
test('reviewed additions have unique source footprints and appearance profiles',()=>{
 assert.equal(new Set(data.buildings.map(b=>b.id)).size,data.buildings.length);
 const additions=data.buildings.filter(b=>b.appearance);assert.equal(additions.length,16);
 for(const b of additions){assert.ok(b.reference.includes('approximate'));assert.deepEqual(b.geometry[0],b.geometry.at(-1));}
 const asko=additions.find(b=>b.id===647795086);assert.equal(asko.appearance.solar,true);
 const model=buildCityLandmark(asko,cityFrame(asko,{lat:62.745594,lon:7.267617}));
 assert.ok(model.children.some(m=>m.material.color.equals(linear(0x253947))),'solar array material is rendered');
 for(const id of [802420811,937743168,1075327150])assert.ok(!data.buildings.some(b=>b.id===id),'stale imagery sites deferred');
});
test('second batch includes ten new footprints and visible pitched roofs',()=>{
 const ids=[183284347,173353997,375783901,179060257,477258059,173353998,945979333,393295960,173301336,683175679];
 for(const id of ids)assert.ok(data.buildings.find(b=>b.id===id));
 for(const id of [179060257,173301336]){
  const b=data.buildings.find(b=>b.id===id),m=buildCityLandmark(b,cityFrame(b,{lat:62.745594,lon:7.267617}));
  const bounds=modelBounds(m);assert.ok(bounds.max.y>b.height+b.appearance.roofRise-.1);
 }
 const b=data.buildings.find(b=>b.id===477258059),m=buildCityLandmark(b,cityFrame(b,{lat:62.745594,lon:7.267617}));
 const glass=m.children.find(o=>o.material.color.equals(linear(0x354b59)));
 const levels=new Set([...glass.geometry.attributes.position.array].filter((_,i)=>i%3===1).map(y=>y.toFixed(2)));
 assert.ok(levels.size>=8,'office window rows must not overlap on one floor');
});
