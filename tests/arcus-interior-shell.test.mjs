import {projectDetail,readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';
import{buildArcusLiningShell,refineArcusInteriorShell}from'../src/aircraft/arcus/arcus-interior-shell.js';
const scene=fixture.arcusScene;
function triangles(g){const p=g.attributes.position,ix=g.index,rows=[];for(let i=0;i<(ix?.count??p.count);i+=3)rows.push([0,1,2].map(j=>readPoint(p,ix?ix.getX(i+j):i+j,new Vector3())));return rows;}
function deviation(source,target){const rows=triangles(source),q=new Vector3();let max=0;for(const t of triangles(target)){const p=t[0].add(t[1]).add(t[2]).scale(1/3);let closest=Infinity;for(const old of rows){projectDetail(p,...old,q);closest=Math.min(closest,Vector3.DistanceSquared(p,q));}max=Math.max(max,Math.sqrt(closest));}return max;}
test('lining join is real recessed geometry with bounded displacement, true edge returns and retained UV charts',async()=>{
 const root=await scene('cockpit-refinement-v1.glb'),mesh=root.getObjectByName('COCKPIT_TUB'),source=mesh.geometry,{geometry,returnEdges}=buildArcusLiningShell(source);assert.equal(returnEdges,38);assert.equal(geometry.attributes.position.count/3,800);assert(deviation(source,geometry)<.0017);
 for(const k of Object.keys(source.attributes))assert(geometry.attributes[k]);for(const attribute of Object.values(geometry.attributes))assert([...attribute.array].every(Number.isFinite));for(const x of geometry.attributes.uv2.array)assert(x>=0&&x<=1);
 const positions=geometry.attributes.position,normals=geometry.attributes.normal;let recessed=0;for(let i=0;i<positions.count;i++){assert(Math.abs(readPoint(normals,i,new Vector3()).length()-1)<1e-4);if(Math.abs(positions.getY(i)+.11)<.002)recessed++;}assert(recessed>20);geometry.dispose();
});
test('fixed sills retain outline and surface within tolerance; moving canopy and control meshes are excluded',async()=>{
 const root=await scene('arcus-s-lod0.glb');for(const side of['L','R']){const mesh=root.getObjectByName('COCKPIT_COAMING_'+side),old=mesh.geometry,position=mesh.position.clone(),quaternion=mesh.quaternion.clone();assert(refineArcusInteriorShell(mesh));assert.equal(mesh.geometry.index.count/3,652);const d=deviation(old,mesh.geometry),reverse=deviation(mesh.geometry,old);assert(Math.max(d,reverse)<.0012,JSON.stringify({side,deviation:d,reverse}));assert(mesh.position.equals(position));assert(mesh.quaternion.equals(quaternion));mesh.geometry.dispose();}
 for(const name of['GLASS','FUSELAGE_|_Arcus_NURBS_quad_skin','CANOPY_FRAME_L']){const mesh=root.getObjectByName(name);if(!mesh?.isMesh)continue;const geometry=mesh.geometry;assert.equal(refineArcusInteriorShell(mesh),false);assert.equal(mesh.geometry,geometry);}
});
