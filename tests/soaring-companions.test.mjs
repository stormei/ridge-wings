import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CALLSIGNS,advanceCompanion,selectThermal} from '../src/flight/soaring-companions.js';
const pilot=()=>({position:new THREE.Vector3(300,900,0),heading:Math.PI,bank:0,vario:0,circling:false});
test('exactly five unique callsigns',()=>{assert.equal(CALLSIGNS.length,5);assert.equal(new Set(CALLSIGNS).size,5)});
test('target selection rejects thermals inside terrain and below the aircraft',()=>{
 const ts=[{id:0,x:0,z:0,base:800,strength:3},{id:1,x:100,z:0,base:1800,strength:3},{id:2,x:200,z:0,base:1800,strength:3}];
 assert.equal(selectThermal(new THREE.Vector3(0,900,0),ts,()=>0).id,1);
 assert.equal(selectThermal(new THREE.Vector3(0,900,0),ts,()=>0,1).id,2);
 assert.equal(selectThermal(new THREE.Vector3(0,900,0),ts,()=>1600),null);
});
test('AI settles into bounded coordinated circles and climbs only in actual lift',()=>{
 const p=pilot(),t={x:0,z:0,radius:800};const env={thermal:t,lift:()=>2.5,ground:()=>0,wind:new THREE.Vector3()};
 for(let i=0;i<120*60;i++)advanceCompanion(p,1/60,env);
 assert.equal(p.mode,'CIRCLING');assert.ok(p.position.y>1000);
 assert.ok(Math.hypot(p.position.x,p.position.z)<350);assert.ok(Math.abs(p.bank)<=.63);
 const before=p.position.y;for(let i=0;i<600;i++)advanceCompanion(p,1/60,{...env,lift:()=>0});assert.ok(p.position.y<before);
});
test('no available thermals is an honest search, not a fake climb',()=>{
 const p=pilot();for(let i=0;i<600;i++)advanceCompanion(p,1/60,{thermal:null,lift:()=>0,ground:()=>0,wind:new THREE.Vector3()});
 assert.equal(p.mode,'SEARCHING');assert.ok(p.position.y<900);assert.ok(Number.isFinite(p.heading));
});
