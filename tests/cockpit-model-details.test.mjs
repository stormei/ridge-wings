import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {flightGeometryFromVertexData} from '../src/aircraft/flight-geometry.js';
import {box,part,expanded,flightModel} from './fixtures/flight-model.js';
import {FlightMaterial} from '../src/aircraft/gltf-materials.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {createInstrumentLens,roundedCockpitHousing,createCockpitModelDetails,smoothDashboardRim} from '../src/rendering/cockpit/cockpit-model-details.js';

test('rim smoothing preserves millimetre bevels, UVs and source geometry',t=>{
 const source=expanded(flightGeometryFromVertexData(CreateCylinderVertexData({diameter:.3,height:.0012,tessellation:32,cap:0})));
 const before=Array.from(source.attributes.position.array),uv=Array.from(source.attributes.uv.array);
 const smooth=smoothDashboardRim(source),unpacked=expanded(smooth);
 assert.deepEqual(Array.from(source.attributes.position.array),before);
 assert.equal(unpacked.attributes.position.count,source.attributes.position.count);
 for(let i=0;i<before.length;i++)assert.ok(Math.abs(unpacked.attributes.position.array[i]-before[i])<1e-7);
 assert.deepEqual(Array.from(unpacked.attributes.uv.array),uv);
 const normals=unpacked.attributes.normal;
 for(let i=0;i<normals.count;i++)assert.ok(Math.abs(normals.getY(i))<1e-5);
 source.dispose();smooth.dispose();unpacked.dispose();
});
test('rim comparison and disposal restore the authored geometry',t=>{
 const model=flightModel(t),source=box(.3,.2,.1),mesh=part(model,source,'panel2',new FlightMaterial({aoMapIntensity:.56}));
 const pass=createCockpitModelDetails(model,{});pass.setEnabled(true);assert.notEqual(mesh.geometry,source);
 pass.setEnabled(false);assert.equal(mesh.geometry,source);assert.equal(mesh.material.aoMapIntensity,.56);
 pass.setEnabled(true);pass.dispose();assert.equal(mesh.geometry,source);assert.equal(mesh.material.aoMapIntensity,.56);
});

test('lens raycast stays ahead of the authored dial and has smooth outward normals',t=>{
 const g=createInstrumentLens(.03729,.00196),mesh=part(flightModel(t),g);
 const ray=new Ray(new Vector3(0,0,.1),new Vector3(0,0,-1));
 const vertex=i=>Vector3.FromArray(g.attributes.position.array,3*g.index.array[i]);
 const hit=ray.intersectsTriangle(vertex(0),vertex(1),vertex(2));
 assert.ok(hit);assert.ok(.1-hit.distance>.00196&&.1-hit.distance<.0025);
 const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){assert.ok(n.getZ(i)>.99);assert.ok(Math.hypot(p.getX(i),p.getY(i))<=.037291);}
 g.dispose();mesh.material.dispose();
});
test('rounded housing retains the original screen and mount dimensions',t=>{
 const g=roundedCockpitHousing(.075,.049,.011);g.computeBoundingBox();const size=g.boundingBox.max.subtract(g.boundingBox.min);
 for(const [a,b]of [[size.x,.075],[size.y,.049],[size.z,.011]])assert.ok(Math.abs(a-b)<1e-6);
 g.dispose();
});
test('detail toggle restores glass, hidden duplicate face and source geometry',t=>{
 const model=flightModel(t),group=part(model,null,'FGI_VARIO');group.position.set(.08,-.038,-1.03);
 const original=createInstrumentLens(.0375,0,0),material=new FlightMaterial();
 const face=part(group,original,'FGI_VARIO_varioface2',material);face.name='FGI_VARIO_varioface2';face.visible=false;face.userData.foregroundCastsShadow=true;
 const lensMaterial=new FlightMaterial({transparent:true});
 const needle=part(group,box(),'FGI_VARIO_varioneedle',material);Quaternion.RotationYawPitchRollToRef(0,0,.7,needle.quaternion);
 const pass=createCockpitModelDetails(model,{glass:lensMaterial});pass.setEnabled(true);
 assert.notEqual(face.geometry,original);assert.equal(face.material,lensMaterial);assert.equal(face.visible,true);assert.equal(face.userData.foregroundCastsShadow,false);
 assert.ok(Math.abs(needle.quaternion.toEulerAngles().z-.7)<1e-7);assert.equal(needle.parent,group);
 pass.setEnabled(false);assert.equal(face.geometry,original);assert.equal(face.material,material);assert.equal(face.visible,false);assert.equal(face.userData.foregroundCastsShadow,true);
 pass.dispose();assert.equal(model.getObjectByName('LS8_Cockpit_BezelLips'),undefined);
});
