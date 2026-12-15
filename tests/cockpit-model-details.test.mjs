import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInstrumentLens,roundedCockpitHousing,createCockpitModelDetails,smoothDashboardRim} from '../src/rendering/cockpit/cockpit-model-details.js';

test('rim smoothing preserves millimetre bevels, UVs and source geometry',()=>{
 const source=new THREE.CylinderGeometry(.15,.15,.0012,32,1,true).toNonIndexed();
 const before=Array.from(source.attributes.position.array),uv=Array.from(source.attributes.uv.array);
 const smooth=smoothDashboardRim(source),expanded=smooth.toNonIndexed();
 assert.deepEqual(Array.from(source.attributes.position.array),before);
 assert.equal(expanded.attributes.position.count,source.attributes.position.count);
 for(let i=0;i<before.length;i++)assert.ok(Math.abs(expanded.attributes.position.array[i]-before[i])<1e-7);
 assert.deepEqual(Array.from(expanded.attributes.uv.array),uv);
 const normals=expanded.attributes.normal;
 for(let i=0;i<normals.count;i++)assert.ok(Math.abs(normals.getY(i))<1e-5);
 source.dispose();smooth.dispose();expanded.dispose();
});
test('rim comparison and disposal restore the authored geometry',()=>{
 const model=new THREE.Group(),source=new THREE.BoxGeometry(.3,.2,.1),mesh=new THREE.Mesh(source,new THREE.MeshStandardMaterial({aoMapIntensity:.56}));mesh.name='panel2';model.add(mesh);
 const pass=createCockpitModelDetails(model,{});pass.setEnabled(true);assert.notEqual(mesh.geometry,source);
 pass.setEnabled(false);assert.equal(mesh.geometry,source);assert.equal(mesh.material.aoMapIntensity,.56);
 pass.setEnabled(true);pass.dispose();assert.equal(mesh.geometry,source);assert.equal(mesh.material.aoMapIntensity,.56);
});

test('lens raycast stays ahead of the authored dial and has smooth outward normals',()=>{
 const g=createInstrumentLens(.03729,.00196),mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial());
 mesh.updateMatrixWorld();const ray=new THREE.Raycaster(new THREE.Vector3(0,0,.1),new THREE.Vector3(0,0,-1));
 const hit=ray.intersectObject(mesh)[0];assert.ok(hit);assert.ok(hit.point.z>.00196&&hit.point.z<.0025);
 const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){assert.ok(n.getZ(i)>.99);assert.ok(Math.hypot(p.getX(i),p.getY(i))<=.037291);}
 g.dispose();mesh.material.dispose();
});
test('rounded housing retains the original screen and mount dimensions',()=>{
 const g=roundedCockpitHousing(.075,.049,.011);g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3());
 for(const [a,b]of [[size.x,.075],[size.y,.049],[size.z,.011]])assert.ok(Math.abs(a-b)<1e-6);
 g.dispose();
});
test('detail toggle restores glass, hidden duplicate face and source geometry',()=>{
 const model=new THREE.Group(),group=new THREE.Group();group.name='FGI_VARIO';group.position.set(.08,-.038,-1.03);model.add(group);
 const original=new THREE.CircleGeometry(.0375),material=new THREE.MeshStandardMaterial();
 const face=new THREE.Mesh(original,material);face.name='FGI_VARIO_varioface2';face.visible=false;face.userData.foregroundCastsShadow=true;group.add(face);
 const lensMaterial=new THREE.MeshPhysicalMaterial({transparent:true});
 const needle=new THREE.Mesh(new THREE.PlaneGeometry(),material);needle.name='FGI_VARIO_varioneedle';needle.rotation.z=.7;group.add(needle);
 const pass=createCockpitModelDetails(model,{glass:lensMaterial});pass.setEnabled(true);
 assert.notEqual(face.geometry,original);assert.equal(face.material,lensMaterial);assert.equal(face.visible,true);assert.equal(face.userData.foregroundCastsShadow,false);
 assert.equal(needle.rotation.z,.7);assert.equal(needle.parent,group);
 pass.setEnabled(false);assert.equal(face.geometry,original);assert.equal(face.material,material);assert.equal(face.visible,false);assert.equal(face.userData.foregroundCastsShadow,true);
 pass.dispose();assert.equal(model.getObjectByName('LS8_Cockpit_BezelLips'),undefined);
});
