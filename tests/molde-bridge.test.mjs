import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildBolsoyBridge,createMoldeBridge} from '../src/scenery/molde/molde-bridge.js';
const site={lat:62.745594,lon:7.267617,elevationM:3};
test('mapped bridge has eleven spans and bounded geometry cost',()=>{
 const b=buildBolsoyBridge(site,()=>2);
 assert.ok(b.userData.length>530&&b.userData.length<580);
 assert.equal(b.userData.spans,11);assert.equal(b.children.length,4);
 assert.ok(Math.abs(b.userData.start.y-2.15)<1e-6);
 for(const m of b.children){assert.ok(m.castShadow&&m.receiveShadow);assert.ok([...m.geometry.attributes.position.array].every(Number.isFinite));}
});
test('waits for terrain and releases meshes on disposal',()=>{
 const s=new THREE.Scene();let height=null;const bridge=createMoldeBridge(s,site,()=>height);
 bridge.update(0);assert.equal(s.children.length,0);height=2;bridge.update(3);assert.equal(s.children.length,1);
 bridge.update(6);assert.equal(s.children.length,1);bridge.dispose();bridge.update(9);assert.equal(s.children.length,0);
});
