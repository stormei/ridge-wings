import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {testScene,FlightPart,streams,FlightMaterial,CreatePlaneVertexData} from './flight-part-fixture.mjs';
import {nativeGaugeAngle,prepareAsk21Cockpit} from '../src/aircraft/ask21/ask21-cockpit.js';

test('legacy rectangular shadow cards and alpha glazing never cast solid shadows',t=>{
 const scene=testScene(t);
 const model=new FlightPart(scene,'Root'),panel=new FlightPart(scene,'Root'),meshes=[];
 for(const [source,transparent]of [['shadow',true],['Face2.001',true],['Face2',true],['vitre',true],['ring',false]]){
  const mesh=new FlightPart(scene,'Mesh',streams(CreatePlaneVertexData({size:1})),new FlightMaterial({transparent}));
  mesh.userData.sourceObject=source;panel.attach(mesh);meshes.push(mesh);
 }
 const pass=prepareAsk21Cockpit(model,panel);
 for(const mesh of meshes){
  const source=mesh.userData.sourceObject;
  assert.equal(mesh.visible,!['shadow','Face2','Face2.001'].includes(source),source);
  assert.equal(mesh.userData.foregroundCastsShadow,source==='ring',source);
 }
 pass.dispose();
});

test('native panel includes authored panel, original gauges and textures, not donor units',()=>{
 const bytes=fs.readFileSync(new URL('../public/models/sailplane/ask21-panel.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 for(const name of ['panelF1','panelF2','asi_backplane','alt_alt-face','vario_Face','turnslip_background','compass_scala'])assert.ok(gltf.nodes.some(n=>n.name.includes(name)),name);
 assert.ok(!gltf.nodes.some(n=>n.name.startsWith('FGI_')||n.name.startsWith('ASK21REF_')));
 assert.ok(gltf.images.length>5);
 assert.ok(gltf.nodes.some(n=>n.extras?.nativeAnimation?.includes('indicated-corr-speed-kt')));
 assert.ok(!gltf.nodes.some(n=>n.name.includes('partial_panel')));
 for(const v of gltf.bufferViews)assert.ok((v.byteOffset||0)+v.byteLength<=gltf.buffers[0].byteLength);
 const curved=gltf.nodes.filter(n=>['panelF1','panelF2'].includes(n.extras?.sourceObject));
 assert.equal(curved.length,2);
 for(const node of curved){assert.equal(node.extras.flightline_mesh_quality,'curved-subdivision-v1');assert.ok(node.extras.flightline_refined_triangles>node.extras.flightline_source_triangles*3)}
});
test('ASK21 canopy is refined offline without changing camera or control markers',()=>{
 const bytes=fs.readFileSync(new URL('../public/models/sailplane/ask21-flightgear.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 for(const name of ['GLASS_FRONT_SURFACE','GLASS_REAR_SURFACE']){
  const node=gltf.nodes.find(n=>n.name===name);assert.ok(node);
  assert.equal(node.extras.flightline_mesh_quality,'curved-subdivision-v1');
  assert.ok(node.extras.flightline_refined_triangles>3000&&node.extras.flightline_refined_triangles<5000);
 }
 for(const name of ['COCKPIT_CAMERA','PHYSICS_CG','AILERON_L','AILERON_R','ELEVATOR','RUDDER'])assert.ok(gltf.nodes.some(n=>n.name===name));
 const camera=gltf.nodes.find(n=>n.name==='COCKPIT_CAMERA');
 camera.translation.forEach((v,i)=>assert.ok(Math.abs(v-[0,.95,-2.56][i])<1e-6));
});
test('XML gauge calibration interpolates and clamps without replacing artwork',()=>{
 const def={entries:[[0,0],[50,60],[100,190]],offset:0,factor:1};
 assert.equal(nativeGaugeAngle(def,75),125);assert.equal(nativeGaugeAngle(def,150),190);
 assert.ok(Math.abs(nativeGaugeAngle({entries:[],factor:.10973,offset:0},1000)-109.73)<1e-9);
});
test('native panel keeps authored placement, updates needles, adds no legs or replacement panel',t=>{
 const scene=testScene(t);
 const model=new FlightPart(scene,'Root'),panel=new FlightPart(scene,'Root'),gauge=new FlightPart(scene,'Root');
 panel.position.set(0,.2,-3.3);gauge.userData.nativeAnimation=JSON.stringify({property:'/instrumentation/airspeed-indicator/indicated-corr-speed-kt',entries:[[0,0],[100,180]],factor:1,offset:0,axis:[0,0,-1]});panel.attach(gauge);
 const pass=prepareAsk21Cockpit(model,panel);assert.deepEqual(panel.position.asArray(),[0,.2,-3.3]);
 pass.update({speed:50});assert.ok(Math.abs(gauge.quaternion.z+Math.SQRT1_2)<1e-8);
 assert.equal(model.getObjectByName('panel1'),undefined);assert.equal(model.getObjectByName('ASK21REF_engine_inactive'),undefined);
 pass.dispose();pass.dispose();
});
