import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {refineLs8Airspeed} from '../src/aircraft/ls8/ls8-airspeed-finish.js';
test('ASI refinement leaves needle, calibration artwork and source resources intact',()=>{
 const model=new THREE.Group(),geometry=new THREE.CircleGeometry(.04,36),map=new THREE.Texture();
 const material=new THREE.MeshStandardMaterial({map}),base=new THREE.Mesh(geometry,material);
 base.name='FGI_ASI_asibase';model.add(base);
 const needle=new THREE.Object3D();needle.name='FGI_ASI_asineedle';needle.rotation.z=.9;model.add(needle);
 const dispose=refineLs8Airspeed(model,8);
 assert.equal(needle.rotation.z,.9);assert.equal(needle.parent,model);
 assert.equal(base.material.map.image,map.image);assert.notEqual(base.material.map,map);
 assert.ok(base.getObjectByName('LS8_ASI_SmoothBezel'));assert.equal(refineLs8Airspeed(model),null);
 dispose();assert.equal(base.geometry,geometry);assert.equal(base.material,material);assert.equal(base.children.length,0);
});
test('other models are not modified',()=>assert.equal(refineLs8Airspeed(new THREE.Group()),null));
