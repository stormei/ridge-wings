import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import data from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
test('Brunvoll buildings have finite batched geometry and remain in mapped bounds',()=>{
 for(const id of [182591186,297520245]){const b=data.buildings.find(b=>b.id===id),f=cityFrame(b,{lat:62.747,lon:7.253}),m=buildCityLandmark(b,f);
  assert.ok(m.children.length<=8);const size=new THREE.Box3().setFromObject(m,true).getSize(new THREE.Vector3());assert.ok(size.y>=10&&size.y<13);
  assert.ok(size.x<f.size.x+8&&size.z<f.size.y+8);
  for(const mesh of m.children){assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));assert.ok([...mesh.geometry.attributes.normal.array].every(Number.isFinite));assert.ok(mesh.castShadow&&mesh.receiveShadow);mesh.geometry.dispose();mesh.material.userData.ownedTexture?.dispose();mesh.material.dispose();}
 }
});
