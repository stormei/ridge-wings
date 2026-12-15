import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createOriginalLs8Interior} from '../src/aircraft/flightgear-interior.js';
test('structural cockpit finishes reuse atlas and supplied normal texture',()=>{
 const map=new THREE.Texture(),normal=new THREE.Texture();
 const source=new THREE.MeshStandardMaterial({name:'LS8_interior_test',map});
 for(const name of ['panel.2','canopyframeint','nose.int','interior']){
  const m=createOriginalLs8Interior(source,name,{compositeNormal:normal});
  assert.ok(m.isMeshStandardMaterial);assert.equal(m.map,map);assert.equal(m.normalMap,normal);assert.ok(m.roughness>=.7);assert.equal(m.metalness,0);
 }
 assert.equal(source.map,map);
});
test('instrument artwork stays on original material path',()=>{
 const source=new THREE.MeshStandardMaterial({name:'LS8_placards_test',map:new THREE.Texture()});
 const m=createOriginalLs8Interior(source,'instrumentFace');
 assert.ok(m.isMeshPhongMaterial);assert.equal(m.map,source.map);
});
