import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {streams} from './flight-part-fixture.mjs';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {FlightPart,FlightMaterial} from './flight-part-fixture.mjs';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import{refineArcusHandle}from'../src/aircraft/arcus/arcus-handle-geometry.js';import{refineArcusControlFitting}from'../src/aircraft/arcus/arcus-control-fittings.js';
test('grip taper preserves travel axis, UVs, source buffers, topology and control pivot',()=>{
 const source=streams(CreateBoxVertexData({width:.03,height:.025,depth:.085}).transform(Matrix.Translation(-.290,-.055,2.13)));const m=new FlightMaterial();m.name='Systems23 | touch finish | Arcus | airbrake blue.001';const mesh=new FlightPart(fixture.world,'Mesh',source,m);mesh.userData.simulator_node_name='SYS23_FRONT_AIRBRAKE_GRIP';mesh.position.set(.1,.2,.3);const before=[...source.attributes.position.array];assert(refineArcusHandle(mesh));assert(mesh.position.equals(new Vector3(.1,.2,.3)));assert.equal(mesh.material,m);assert.deepEqual(source.attributes.position.array,new Float32Array(before));assert.deepEqual(mesh.geometry.index.array,source.index.array);assert.deepEqual(mesh.geometry.attributes.uv.array,source.attributes.uv.array);
 const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;for(let i=0;i<p.count;i++){assert.equal(p.getZ(i),source.attributes.position.getZ(i));assert(Math.abs(p.getX(i)-source.attributes.position.getX(i))<.0013);assert(Math.abs(readPoint(n,i,new Vector3()).length()-1)<1e-6);}
 mesh.geometry.dispose();source.dispose();m.dispose();
});
test('metal mounting collar has a genuine shaft opening and retains attachment bounds',()=>{
 const source=streams(CreateCylinderVertexData({diameter:.008,height:.0014,tessellation:20}).transform(Matrix.RotationZ(Math.PI/2).multiply(Matrix.Translation(-.223,-.14,.57))));source.computeBoundingBox();const m=new FlightMaterial();m.name='Hand controls | nickel plated hardware | contact AO.004';const mesh=new FlightPart(fixture.world,'Mesh',source,m);mesh.userData.simulator_node_name='SEAT_REVIEW_FRONT | Backrest inclination stem collar';assert(refineArcusControlFitting(mesh));const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,c=source.boundingBox.min.add(source.boundingBox.max).scale(.5);assert(Vector3.Distance(g.boundingBox.min,source.boundingBox.min)<1e-7);assert(Vector3.Distance(g.boundingBox.max,source.boundingBox.max)<1e-7);let face=0;for(let i=0;i<p.count;i++)if(Math.abs(n.getX(i))>.99){face++;assert(Math.hypot(p.getY(i)-c.y,p.getZ(i)-c.z)>.0015,'annular face leaves the shaft bore open');}assert(face>0);assert.equal(p.count/3,84);assert(g.attributes.uv);g.dispose();source.dispose();m.dispose();
});
