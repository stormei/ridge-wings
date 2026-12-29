import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {modelBounds} from './molde-model-bounds.mjs';
import {buildMoldeLandmark,createMoldeLandmarks,landmarkFrame} from '../src/scenery/molde/molde-landmarks.js';
import data from '../public/scenery/molde/landmarks.json' with {type:'json'};
test('mapped axes replace hard-coded building headings',()=>{
 const site={lat:62.745594,lon:7.267617};
 const hotel=landmarkFrame(data.buildings[0],site),church=landmarkFrame(data.buildings[1],site);
 const hotelAxis=new Vector3(1,0,0).applyRotationQuaternionInPlace(Quaternion.RotationAxis(Vector3.Up(),hotel.yaw));
 const churchAxis=new Vector3(0,0,1).applyRotationQuaternionInPlace(Quaternion.RotationAxis(Vector3.Up(),church.yaw));
 assert.ok(hotelAxis.z>.99,'hotel runs toward fjord/south');
 assert.ok(churchAxis.x>.95&&churchAxis.z<0,'nave runs east-northeast');
 assert.ok(hotel.length>65&&hotel.length<85);assert.ok(church.length>45&&church.length<65);
 const southWest=new Vector3(-17,0,-24).applyRotationQuaternionInPlace(Quaternion.RotationAxis(Vector3.Up(),church.yaw));
 assert.ok(southWest.x<0&&southWest.z>0,'tower stays southwest of nave');
});
test('both landmarks have finite lit geometry and a small draw-call budget',()=>{
 for(const kind of ['seilet','cathedral']){
  const model=buildMoldeLandmark(kind),bounds=modelBounds(model),size=bounds.size;
  assert.ok(model.children.length<=7);assert.ok(size.y>=50&&size.y<65);
  for(const mesh of model.children){assert.ok(mesh.geometry.attributes.position.count>0);assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));assert.ok(mesh.castShadow&&mesh.receiveShadow);mesh.geometry.dispose();mesh.material.dispose();}
 }
});
test('landmarks wait for terrain, use Molde coordinates and dispose',()=>{
 const scene={};let height=null;const landmarks=createMoldeLandmarks(scene,{lat:62.745594,lon:7.267617,elevationM:3},()=>height);
 landmarks.update(0);assert.ok(scene.airfieldParts.every(m=>!m.visible));height=10;landmarks.update(3);
 assert.equal(scene.airfieldParts.length,32);assert.ok(scene.airfieldParts.every(m=>m.visible&&Number.isFinite(m.position.x)&&Math.abs(m.position.y-9.6)<.06));
 landmarks.dispose();assert.equal(scene.airfieldParts.length,0);
});
