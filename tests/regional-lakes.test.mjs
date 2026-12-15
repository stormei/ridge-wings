import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {indexRegionalLakes,createRegionalLakes} from '../src/scenery/water/regional-lakes.js';
test('regional lakes retain individual elevations and exclude islands',()=>{
 const p={outer:[[0,0],[100,0],[100,100],[0,100]],holes:[[[40,40],[60,40],[60,60],[40,60]]]};
 const index=indexRegionalLakes([{name:'Test',elevation:900,polygons:[p]}]);
 assert.equal(index.at(10,10).elevation,900);assert.equal(index.at(50,50),null);assert.equal(index.at(-1,10),null);
 const scene=new THREE.Scene(),material=new THREE.MeshPhysicalMaterial();
 const layer=createRegionalLakes({scene,index,originElevation:583,sourceMaterial:material});
 layer.update(new THREE.Vector3(),0);assert.equal(scene.children[0].children[0].position.y,317.04);
 layer.update(new THREE.Vector3(100000,0,0),1);assert.equal(scene.children[0].children[0].visible,false);
 layer.dispose();assert.equal(scene.children.length,0);material.dispose();
});
test('Bjorli catalog has complete geometry and recorded elevations',()=>{
 const {lakes}=JSON.parse(readFileSync(new URL('../public/scenery/bjorli/regional-lakes.json',import.meta.url)));
 assert.equal(lakes.length,121);assert.equal(new Set(lakes.map(l=>l.id)).size,lakes.length);
 for(const l of lakes){assert.ok(Number.isFinite(l.elevation));assert.ok(l.areaM2>=50000);for(const p of l.polygons){assert.ok(p.outer.length>=3);for(const r of [p.outer,...p.holes])for(const point of r)assert.ok(point.every(Number.isFinite));}}
});
test('offline batches bound draw calls and retain valid upward-facing lake geometry',()=>{
 const {lakes,renderBatches}=JSON.parse(readFileSync(new URL('../public/scenery/bjorli/regional-lakes.json',import.meta.url)));
 assert.equal(renderBatches.length,11);
 const elevations=new Set(lakes.map(l=>l.elevation));
 for(const b of renderBatches){
  assert.ok(b.positions.every(Number.isFinite));
  for(let i=1;i<b.positions.length;i+=3)assert.ok(elevations.has(b.positions[i]));
  for(const idx of b.indices)assert.ok(Number.isInteger(idx)&&idx>=0&&idx<b.positions.length/3);
  for(let i=0;i<b.indices.length;i+=3){const a=b.indices[i]*3,c=b.indices[i+1]*3,d=b.indices[i+2]*3;
   const up=(b.positions[c+2]-b.positions[a+2])*(b.positions[d]-b.positions[a])-(b.positions[c]-b.positions[a])*(b.positions[d+2]-b.positions[a+2]);
   assert.ok(up>=-.001);
  }
 }
 const scene=new THREE.Scene(),material=new THREE.MeshPhysicalMaterial();
 const layer=createRegionalLakes({scene,index:indexRegionalLakes(lakes),originElevation:583,sourceMaterial:material,renderBatches});
 const root=scene.children[0];assert.equal(root.children.length,11);
 for(let i=0;i<10;i++)layer.update(new THREE.Vector3(),i/60);
 assert.equal(root.children.length,11,'updates must never triangulate or create more meshes');
 layer.dispose();assert.equal(scene.children.length,0);material.dispose();
});
