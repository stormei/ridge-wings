import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {alignDiscusFlightFrame,discusControlState,DISCUS2B} from '../src/aircraft/discus/discus2b-aircraft.js';
import {prepareDiscus2b} from '../public/models/discus-2b/discus2b-aircraft.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const threeDir=path.resolve(process.argv[2]??'node_modules/three');
const THREE=await import(pathToFileURL(path.join(threeDir,'build/three.module.js')));
const {GLTFLoader}=await import(pathToFileURL(path.join(threeDir,'examples/jsm/loaders/GLTFLoader.js')));
const manifest=JSON.parse(await fs.readFile(path.join(root,'public/models/discus-2b/aircraft.json')));
const digest=array=>crypto.createHash('sha256').update(Buffer.from(array.buffer,array.byteOffset,array.byteLength)).digest('hex');
const results=[];
for(const name of ['discus2b-aircraft.mjs','aircraft-controls.mjs'])assert.equal(await fs.readFile(path.join(root,'aircraft/discus-2b',name),'utf8'),await fs.readFile(path.join(root,'public/models/discus-2b',name),'utf8'),'Bundled adapter must equal supplied module');
assert.equal(DISCUS2B.initialGear,1);assert.equal(DISCUS2B.retractableGear,true);
for(const heading of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
 const host=new THREE.Group();host.rotation.set(0,Math.PI-heading,0,'YXZ');
 const expected=new THREE.Vector3(0,0,1).applyQuaternion(host.quaternion);
 alignDiscusFlightFrame(host);
 assert(new THREE.Vector3(0,0,-1).applyQuaternion(host.quaternion).distanceTo(expected)<1e-8);
}
assert.equal(discusControlState({aileron:.5,rudder:-.2},name=>name==='fcs/elevator-pos-norm'?-.4:0).elevator,.4);

for(const [lod,entry] of manifest.lods.entries()){
 const bytes=await fs.readFile(path.join(root,'public/models/discus-2b',entry.model));
 const loader=new GLTFLoader();loader.register(()=>({name:'GEOMETRY_TEST',loadTexture:async()=>new THREE.Texture()}));
 const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const model=gltf.scene,before=[];
 model.traverse(o=>{if(o.isMesh)before.push({o,geometry:o.geometry,position:digest(o.geometry.attributes.position.array),normals:digest(o.geometry.attributes.normal.array),material:o.material,uvs:Object.fromEntries(Object.entries(o.geometry.attributes).filter(([n])=>n.startsWith('uv')).map(([n,a])=>[n,digest(a.array)]))});});
 const api=prepareDiscus2b(model,{anisotropy:8});assert.equal(api.triangles,entry.triangles);assert(api.triangles<50000);
 assert.equal(prepareDiscus2b(model),api,'Preparation must be idempotent');
 const cg=model.getObjectByName('PHYSICS_CG');assert(cg.getWorldPosition(new THREE.Vector3()).length()<1e-6,'CG alignment');
 const forward=new THREE.Vector3(0,0,1).applyQuaternion(model.quaternion);assert(forward.distanceTo(new THREE.Vector3(0,0,-1))<1e-6,'Forward direction');
 const parent=new THREE.Group();parent.position.set(400,700,-1200);parent.rotation.set(.2,-.5,.1);parent.add(model);parent.updateMatrixWorld(true);
 const eye=api.getPilotEye(new THREE.Vector3());assert(eye.distanceTo(new THREE.Vector3(0,.185,-.82))<1e-6,'Pilot eye must be in aircraft-parent coordinates');
 const animated=['CANOPY_HINGE','STICK','WHEEL_BRAKE_LEVER','AILERON_L_INNER','AILERON_L_OUTER','AILERON_R_INNER','AILERON_R_OUTER','ELEVATOR_L','ELEVATOR_R','RUDDER'];
 const gear=model.getObjectByName('GEAR_WHEEL'),gearPosition=gear.position.clone(),gearRotation=gear.quaternion.clone();
 const neutral=animated.map(n=>({node:model.getObjectByName(n),q:model.getObjectByName(n).quaternion.clone()}));
 for(const v of [-1,-.5,0,.5,1,1,NaN,Infinity,0]){
  api.update({aileron:v,elevator:v,rudder:v,airbrake:Math.abs(v),canopyOpen:Math.abs(v),wheelBrake:Math.abs(v)});
  model.traverse(o=>{assert([...o.position,...o.quaternion,...o.scale].every(Number.isFinite),'Finite transforms');});
 }
 assert(gear.position.equals(gearPosition));assert(gear.quaternion.equals(gearRotation));
 api.reset();for(const {node,q} of neutral)assert(node.quaternion.angleTo(q)<1e-7,`Neutral return: ${node.name}`);
 api.update({airbrake:1});
 const br=model.getObjectByName('AIRBRAKE_R'),secondary=model.getObjectByName('AIRBRAKE_SECONDARY_R');
 const deployed=br.position.y;api.reset();assert(Math.abs(deployed-br.position.y-.16)<1e-6,'Primary airbrake stroke');
 const secondaryRest=secondary.position.y;api.update({airbrake:1});assert(Math.abs(secondary.position.y-secondaryRest+.08)<1e-6,'Nested airbrake relative stroke');api.reset();
 for(const b of before){assert.equal(b.o.geometry,b.geometry);assert.equal(b.o.material,b.material);for(const [name,hash] of Object.entries(b.uvs))assert.equal(digest(b.o.geometry.attributes[name].array),hash);assert.equal(digest(b.o.geometry.attributes.position.array),b.position);assert.equal(digest(b.o.geometry.attributes.normal.array),b.normals);}
 let disposeCount=0;const geometry=before[0].geometry;geometry.addEventListener('dispose',()=>disposeCount++);api.dispose();api.dispose();assert.equal(disposeCount,1,'Dispose only once');assert.equal(model.parent,null);
 results.push({lod,triangles:api.triangles,bytes:bytes.length,checks:'PASS: CG, forward axis, pilot eye, idempotence, finite/clamped controls, neutral return, nested brakes, preserved geometry/normals/materials, resource cleanup'});
}
const report={checks:'PASS',scope:'Unmodified supplied adapter; runtime instruments and gear tested in discus2b-systems.test.mjs',asset_revision:41,loader:'Ridge Wing installed Three.js GLTFLoader',texture_decode:'Geometry tests use placeholder textures; real textures checked separately in browser preview.',lods:results,flight_dynamics_included:false,gear_retraction_calibrated:false,avionics_calibrated:false};
await fs.mkdir(path.join(root,'reports'),{recursive:true});
await fs.writeFile(path.join(root,'reports/discus2b-import-validation.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
