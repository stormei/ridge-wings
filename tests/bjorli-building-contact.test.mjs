import test from 'node:test';import assert from 'node:assert/strict';
import {createBuildingContact} from '../src/scenery/bjorli/bjorli-building-contact.js';
import {BJORLI_BUILDINGS} from '../src/scenery/bjorli/bjorli-airfield.js';
test('building contact uses one small batch and follows terrain revisions',()=>{
 let level=0;const mesh=createBuildingContact(BJORLI_BUILDINGS,()=>level);
 assert.equal(mesh.children.length,0);assert.equal(mesh.material.map.image.width,64);assert.equal(mesh.castShadow,false);assert.equal(mesh.material.depthWrite,false);
 assert.ok(mesh.geometry.index.count/3<600);const a=mesh.material.map.image.data;assert.equal(a[3],0);assert.ok(a[(32*64+32)*4+3]>90);
 level=2;mesh.userData.refresh();const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-2.205)<1e-5);
 mesh.geometry.dispose();mesh.material.map.dispose();mesh.material.dispose();
});
