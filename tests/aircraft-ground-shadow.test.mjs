import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {groundShadowSettings,createAircraftGroundShadow} from '../src/aircraft/aircraft-ground-shadow.js';
test('ground shadow fades at altitude, missing terrain and night',()=>{
 const sun=new THREE.Vector3(.4,.8,.3).normalize();
 assert.ok(groundShadowSettings(new THREE.Vector3(0,10,0),sun,()=>0).strength>.6);
 assert.equal(groundShadowSettings(new THREE.Vector3(0,900,0),sun,()=>0).strength,0);
 assert.equal(groundShadowSettings(new THREE.Vector3(0,10,0),new THREE.Vector3(1,-.2,0),()=>0).strength,0);
 assert.equal(groundShadowSettings(new THREE.Vector3(0,10,0),sun,()=>null).strength,0);
});
test('shadow proxies share deformed wing geometry without writing world colour or depth',()=>{
 const scene=new THREE.Scene(),aircraft=new THREE.Group();scene.add(aircraft);aircraft.position.set(10,20,30);
 const wing=new THREE.Mesh(new THREE.BoxGeometry(15,.1,1));wing.name='wings';wing.layers.set(1);aircraft.add(wing);
 const glass=new THREE.Mesh(new THREE.SphereGeometry());glass.name='canopyglass';aircraft.add(glass);
 const shadow=createAircraftGroundShadow(scene,aircraft);shadow.update(true);
 const group=scene.getObjectByName('AIRCRAFT_GROUND_SHADOW'),copy=group.children[0];
 assert.equal(shadow.count,1);assert.equal(copy.geometry,wing.geometry);assert.ok(copy.castShadow);assert.equal(copy.layers.mask,1);
 assert.equal(copy.material.colorWrite,false);assert.equal(copy.material.depthWrite,false);assert.deepEqual(copy.matrix.elements,wing.matrixWorld.elements);
 shadow.update(false);assert.equal(group.visible,false);shadow.dispose();assert.equal(scene.getObjectByName(group.name),undefined);
});
