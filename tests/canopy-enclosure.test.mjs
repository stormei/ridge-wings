import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {flightGeometryFromVertexData} from '../src/aircraft/flight-geometry.js';
import {box,part,expanded,flightModel} from './fixtures/flight-model.js';
import {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {CreatePlaneVertexData} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {auditCanopyShell,createCanopyLowerSeal} from '../src/rendering/cockpit/canopy-enclosure.js';

test('eye and normals audit is invariant under aircraft world transform',t=>{
 const aircraft=flightModel(t),g=flightGeometryFromVertexData(CreateSphereVertexData({diameter:1,segments:12}));
 const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));
 const mesh=part(aircraft,g);aircraft.position.set(2000,700,-300);Quaternion.RotationYawPitchRollToRef(.7,.1,.3,aircraft.quaternion);
 const before=Array.from(g.attributes.position.array),report=auditCanopyShell(mesh,aircraft,new Vector3());
 assert.equal(report.eyeInsideBounds,true);assert.equal(report.inwardFraction,1);assert.ok(Math.abs(report.minVertexDistance-.5)<1e-6);
 assert.deepEqual(Array.from(g.attributes.position.array),before);
 assert.equal(createCanopyLowerSeal(mesh,aircraft,new Vector3()),null);
 g.dispose();mesh.material.dispose();
});
test('gasket follows genuine lower boundary only, and welds duplicate UV seam vertices',t=>{
 const aircraft=flightModel(t),g=expanded(flightGeometryFromVertexData(CreatePlaneVertexData({size:.2})));
 const mesh=part(aircraft,g);mesh.position.y=-.1;Quaternion.RotationYawPitchRollToRef(0,Math.PI/2,0,mesh.quaternion);
 const seal=createCanopyLowerSeal(mesh,aircraft,new Vector3());assert.ok(seal);assert.equal(seal.parent,aircraft);
 // Four boundary segments, no fifth cylinder along the shared triangle edge.
 assert.equal(seal.geometry.attributes.position.count,4*CreateCylinderVertexData({diameter:.0032,height:.2,tessellation:6}).positions.length/3);
 seal.geometry.computeBoundingBox();assert.ok(seal.geometry.boundingBox.max.y<-.098);
 seal.geometry.dispose();seal.material.dispose();g.dispose();mesh.material.dispose();
});
test('closed thin shell uses sharp lower rim, not smooth optical facets',t=>{
 const aircraft=flightModel(t),g=box(.2,.004,.2),mesh=part(aircraft,g);mesh.position.y=-.1;
 const seal=createCanopyLowerSeal(mesh,aircraft,new Vector3());assert.ok(seal);
 seal.geometry.computeBoundingBox();assert.ok(seal.geometry.boundingBox.max.y<-.095);
 assert.ok(seal.geometry.attributes.position.count<1000);
 seal.geometry.dispose();seal.material.dispose();g.dispose();mesh.material.dispose();
});
