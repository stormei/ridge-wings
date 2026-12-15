import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {MOLDE_RUNWAY_ENDS} from '../src/scenery/runway-surface.js';
import {removeUpwardCaps} from '../src/scenery/landmark-geometry.js';
import data from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
test('Glamox roof shader compiles its uniforms repeatedly without changing colours',()=>{
 const b=data.buildings.find(b=>b.id===183284347),m=buildCityLandmark(b,cityFrame(b,{lat:62.745594,lon:7.267617}));
 const roof=m.children.find(o=>o.material.customProgramCacheKey()==='single-surface-two-tone-roof-v1').material;
 const compile=()=>{const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};roof.onBeforeCompile(s);return s.uniforms.roofAlternateRatio.value.toArray();};
 const first=compile();assert.ok(first.every(Number.isFinite));assert.deepEqual(compile(),first);
 m.traverse(o=>{o.geometry?.dispose();o.material?.userData.ownedTexture?.dispose();o.material?.dispose();});
});
test('Molde 07 is on west approach and 25 on east approach',()=>{
 const heading=70.98*Math.PI/180;
 for(const end of MOLDE_RUNWAY_ENDS){
  const p=new THREE.Vector3(0,0,end.sign*1110).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI-heading);
  assert.equal(p.x<0,end.number==='07');assert.equal(p.z>0,end.number==='07');
 }
});
test('building body keeps walls and underside but no competing roof cap',()=>{
 const g=removeUpwardCaps(new THREE.BoxGeometry(20,10,30));
 assert.equal(g.attributes.position.count,30);
 for(const name of ['position','normal','uv'])assert.equal(g.attributes[name].count,30);
 for(let i=0;i<30;i++)assert.ok(g.attributes.normal.getY(i)<.99);
 g.dispose();
});
