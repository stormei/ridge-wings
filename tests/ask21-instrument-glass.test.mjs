import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {addAsk21InstrumentGlass,ensureAsk21CanopyUv} from '../src/aircraft/ask21/ask21-instrument-glass.js';

test('collapsed canopy UVs are repaired once and remain attached to the geometry',()=>{
 const geometry=new THREE.SphereGeometry(1,16,8);
 geometry.attributes.uv.array.fill(0);
 ensureAsk21CanopyUv(geometry);
 const uv=geometry.attributes.uv,saved=uv.array.slice();
 assert.ok(Math.max(...saved)-Math.min(...saved)>.9);
 assert.ok([...saved].every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 ensureAsk21CanopyUv(geometry);
 assert.equal(geometry.attributes.uv,uv);assert.deepEqual(uv.array,saved);
 geometry.dispose();
});

test('native instrument lenses sit in front of needles, preserve mounts and reuse glass',()=>{
 const panel=new THREE.Group(),group=new THREE.Group();group.name='ASK21_NATIVE_front_asi';
 group.position.set(.1,.2,-3);panel.add(group);
 const dial=new THREE.Mesh(new THREE.CircleGeometry(.04,32),new THREE.MeshStandardMaterial());
 dial.userData.sourceObject='backplane';group.add(dial);
 const pivot=new THREE.Group();pivot.position.z=.004;group.add(pivot);
 const needle=new THREE.Mesh(new THREE.PlaneGeometry(.002,.03),dial.material);
 needle.userData.sourceObject='Needle';pivot.add(needle);
 const glass=new THREE.MeshPhysicalMaterial({transparent:true,opacity:.08});
 const dispose=addAsk21InstrumentGlass(panel,glass),lens=group.getObjectByName('ASK21_NATIVE_front_asi_glass');
 assert.ok(lens);assert.equal(lens.material,glass);assert.equal(lens.userData.instrumentLens,true);
 assert.ok(lens.position.z>.004);assert.ok(lens.geometry.parameters.radius<.04);
 const seal=group.getObjectByName('ASK21_NATIVE_front_asi_lens_seal');
 assert.ok(seal);assert.equal(seal.geometry.type,'TorusGeometry');
 assert.equal(seal.userData.foregroundCastsShadow,false);
 assert.ok(seal.position.z>lens.position.z);
 assert.deepEqual(group.position.toArray(),[.1,.2,-3]);assert.equal(dial.visible,true);
 let disposed=false;glass.addEventListener('dispose',()=>{disposed=true});dispose();assert.equal(disposed,false);
});
