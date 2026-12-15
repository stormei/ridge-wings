import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {auditCanopyShell,createCanopyLowerSeal} from '../src/rendering/cockpit/canopy-enclosure.js';

test('eye and normals audit is invariant under aircraft world transform',()=>{
 const aircraft=new THREE.Group(),g=new THREE.SphereGeometry(.5,16,8);
 const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));
 const mesh=new THREE.Mesh(g);aircraft.add(mesh);aircraft.position.set(2000,700,-300);aircraft.rotation.set(.1,.7,.3);
 const before=Array.from(g.attributes.position.array),report=auditCanopyShell(mesh,aircraft,new THREE.Vector3());
 assert.equal(report.eyeInsideBounds,true);assert.equal(report.inwardFraction,1);assert.ok(Math.abs(report.minVertexDistance-.5)<1e-6);
 assert.deepEqual(Array.from(g.attributes.position.array),before);
 assert.equal(createCanopyLowerSeal(mesh,aircraft,new THREE.Vector3()),null);
 g.dispose();mesh.material.dispose();
});
test('gasket follows genuine lower boundary only, and welds duplicate UV seam vertices',()=>{
 const aircraft=new THREE.Group(),g=new THREE.PlaneGeometry(.2,.2).toNonIndexed();g.rotateX(Math.PI/2);g.translate(0,-.1,0);
 const mesh=new THREE.Mesh(g);aircraft.add(mesh);
 const seal=createCanopyLowerSeal(mesh,aircraft,new THREE.Vector3());assert.ok(seal);assert.equal(seal.parent,aircraft);
 // Four boundary segments, no fifth cylinder along the shared triangle edge.
 assert.equal(seal.geometry.attributes.position.count,4*new THREE.CylinderGeometry(.0016,.0016,.2,6,1,false).attributes.position.count);
 seal.geometry.computeBoundingBox();assert.ok(seal.geometry.boundingBox.max.y<-.098);
 seal.geometry.dispose();seal.material.dispose();g.dispose();mesh.material.dispose();
});
test('closed thin shell uses sharp lower rim, not smooth optical facets',()=>{
 const aircraft=new THREE.Group(),g=new THREE.BoxGeometry(.2,.004,.2),mesh=new THREE.Mesh(g);mesh.position.y=-.1;aircraft.add(mesh);
 const seal=createCanopyLowerSeal(mesh,aircraft,new THREE.Vector3());assert.ok(seal);
 seal.geometry.computeBoundingBox();assert.ok(seal.geometry.boundingBox.max.y<-.095);
 assert.ok(seal.geometry.attributes.position.count<1000);
 seal.geometry.dispose();seal.material.dispose();g.dispose();mesh.material.dispose();
});
