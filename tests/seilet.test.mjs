import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSeilet} from '../src/scenery/seilet-landmark.js';
test('Seilet has dielectric curtain wall, finite normals and a bounded mesh budget',()=>{
 const m=buildSeilet();assert.ok(m.children.length<=7);
 const glass=m.children.find(o=>o.material.isMeshPhysicalMaterial);
 assert.ok(glass);assert.equal(glass.material.metalness,0);assert.equal(glass.material.transparent,false);assert.ok(glass.material.roughness<.2);
 const normals=glass.geometry.attributes.normal;
 assert.ok(Array.from({length:normals.count},(_,i)=>normals.getY(i)).some(y=>y>.3&&y<.9),'inclined landward facade must be glass');
 for(const o of m.children){assert.ok([...o.geometry.attributes.normal.array].every(Number.isFinite));assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));assert.ok(o.castShadow&&o.receiveShadow);o.geometry.dispose();o.material.userData.ownedTexture?.dispose();o.material.dispose();}
});
