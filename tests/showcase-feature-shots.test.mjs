import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fjordRevealOffset,cloudEmergenceOffset,crossingGliderPose,sunsetFrame} from '../src/showcase/showcase-feature-shots.js';
test('sunset camera keeps aircraft and real sun in frame with safe clearance',()=>{
 const position=new THREE.Vector3(100,2600,-300),sun=new THREE.Vector3(.8,.12,.4).normalize();
 for(let u=0;u<=1;u+=.02){
  const shot=sunsetFrame(position,sun,u),camera=new THREE.PerspectiveCamera(50,1.5,1,500000);
  camera.position.copy(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  const aircraft=position.clone().project(camera),disk=shot.camera.clone().addScaledVector(sun,9000).project(camera);
  for(const p of [aircraft,disk])assert.ok(Math.abs(p.x)<.8&&Math.abs(p.y)<.8);
  assert.ok(shot.camera.distanceTo(position)>25);
 }
});
test('sunset aircraft crosses the sun before the closing fade',()=>{
 const position=new THREE.Vector3(100,2600,-300),sun=new THREE.Vector3(.8,.06,.4).normalize();
 const separation=progress=>{
  const shot=sunsetFrame(position,sun,progress),camera=new THREE.PerspectiveCamera(50,1.5,1,500000);
  camera.position.copy(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  return position.clone().project(camera).sub(shot.camera.clone().addScaledVector(sun,9000).project(camera));
 };
 assert.ok(separation(0).x*separation(.65).x<0);
 const centre=separation(.325);
 assert.ok(Math.hypot(centre.x,centre.y)<.001);
});
test('sunset arc moves the sun across the optical centre smoothly',()=>{
 const position=new THREE.Vector3(0,2600,0),sun=new THREE.Vector3(.8,.06,.4).normalize();
 const sunX=progress=>{
  const shot=sunsetFrame(position,sun,progress),camera=new THREE.PerspectiveCamera(50,1.5,1,500000);
  camera.position.copy(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  return shot.camera.clone().addScaledVector(sun,9000).project(camera).x;
 };
 assert.ok(sunX(0)*sunX(.65)<0);
 assert.ok(Math.abs(sunX(0)-sunX(.65))>.5);
 for(let u=0;u<1;u+=.001){
  const a=sunsetFrame(position,sun,u),b=sunsetFrame(position,sun,u+.001);
  assert.ok(a.camera.distanceTo(b.camera)<.07);
  assert.ok(a.target.distanceTo(b.target)<.07);
 }
});
test('fjord reveal starts near the wing and smoothly opens over sixteen seconds',()=>{
 assert.ok(fjordRevealOffset(0,0).length()>10);
 assert.ok(fjordRevealOffset(0,0).length()<12);
 assert.ok(fjordRevealOffset(16,0).length()>32);
 for(let t=0;t<22;t+=.01)assert.ok(fjordRevealOffset(t+.01,0).distanceTo(fjordRevealOffset(t,0))<.08);
});
test('cloud reveal clears the 20 metre Arcus and opens smoothly',()=>{
 for(let u=0;u<=1;u+=.01){
  assert.ok(cloudEmergenceOffset(u).length()>24);
  assert.ok(cloudEmergenceOffset(u).length()<35,'maintain formation framing');
 }
 assert.ok(cloudEmergenceOffset(0).distanceTo(cloudEmergenceOffset(1))<16,'smooth expanding reveal');
});
test('crossing pass preserves separation and passes across the field of view',()=>{
 assert.ok(crossingGliderPose(0).offset.x<0);
 assert.ok(crossingGliderPose(12).offset.x>0);
 for(let t=0;t<=12;t+=.1)assert.ok(crossingGliderPose(t).offset.length()>40);
});
