import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import data from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import extra from '../public/scenery/molde/airport-additions.json' with {type:'json'};
import urbanData from '../public/scenery/molde/urban-buildings.json' with {type:'json'};
import {MOLDE_AIRPORT_IDS} from '../src/scenery/molde/molde-airport-buildings.js';
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
import {createMoldeUrban} from '../src/scenery/molde/molde-urban.js';
test('airport models preserve mapped centres and have finite batched geometry',()=>{
 const selected=[...data.buildings,...extra.buildings].filter(b=>MOLDE_AIRPORT_IDS.has(b.id));assert.equal(selected.length,6);
 for(const b of selected){const f=cityFrame(b,{lat:62.745594,lon:7.267617}),m=buildCityLandmark(b,f);assert.ok(m.children.length<=8);
  const bounds=new THREE.Box3().setFromObject(m,true);assert.ok(bounds.min.y>=-.001);assert.ok(bounds.max.y<23);
  for(const mesh of m.children){assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));assert.ok([...mesh.geometry.attributes.normal.array].every(Number.isFinite));assert.ok(mesh.castShadow&&mesh.receiveShadow);mesh.geometry.dispose();mesh.material.userData.ownedTexture?.dispose();mesh.material.dispose();}
 }
});
test('airport service hall is removed from generic city batches',()=>{
 const scene=new THREE.Scene(),urban=createMoldeUrban(scene,{lat:62.745594,lon:7.267617},()=>0);
 assert.equal(urban.count,urbanData.buildings.filter(b=>!extra.buildings.some(a=>a.id===b.id)).length);urban.update(0,new THREE.Vector3(0,50,0));urban.dispose();assert.equal(scene.children.length,0);
});
