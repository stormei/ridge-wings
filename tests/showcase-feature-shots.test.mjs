import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {FlightProjection} from '../src/ui/flight-projection.js';
const project=(camera,p)=>new FlightProjection().sync(camera).project(p,new Vector3());
import test from 'node:test';
import assert from 'node:assert/strict';
import {fjordRevealOffset,cloudEmergenceOffset,crossingGliderPose,sunsetFrame} from '../src/showcase/showcase-feature-shots.js';
test('sunset camera keeps aircraft and real sun in frame with safe clearance',()=>{
 const position=new Vector3(100,2600,-300),sun=new Vector3(.8,.12,.4).normalize();
 for(let u=0;u<=1;u+=.02){
  const shot=sunsetFrame(position,sun,u),camera=new InspectionCamera(50,1.5,1,500000);
  camera.position.copyFrom(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  const aircraft=project(camera,position),disk=project(camera,shot.camera.add(sun.scale(9000)));
  for(const p of [aircraft,disk])assert.ok(Math.abs(p.x)<.8&&Math.abs(p.y)<.8);
  assert.ok(Vector3.Distance(shot.camera,position)>25);
 }
});
test('sunset aircraft crosses the sun before the closing fade',()=>{
 const position=new Vector3(100,2600,-300),sun=new Vector3(.8,.06,.4).normalize();
 const separation=progress=>{
  const shot=sunsetFrame(position,sun,progress),camera=new InspectionCamera(50,1.5,1,500000);
  camera.position.copyFrom(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  return project(camera,position).subtract(project(camera,shot.camera.add(sun.scale(9000))));
 };
 assert.ok(separation(0).x*separation(.65).x<0);
 const centre=separation(.325);
 assert.ok(Math.hypot(centre.x,centre.y)<.001);
});
test('sunset arc moves the sun across the optical centre smoothly',()=>{
 const position=new Vector3(0,2600,0),sun=new Vector3(.8,.06,.4).normalize();
 const sunX=progress=>{
  const shot=sunsetFrame(position,sun,progress),camera=new InspectionCamera(50,1.5,1,500000);
  camera.position.copyFrom(shot.camera);camera.lookAt(shot.target);camera.updateMatrixWorld();
  return project(camera,shot.camera.add(sun.scale(9000))).x;
 };
 assert.ok(sunX(0)*sunX(.65)<0);
 assert.ok(Math.abs(sunX(0)-sunX(.65))>.5);
 for(let u=0;u<1;u+=.001){
  const a=sunsetFrame(position,sun,u),b=sunsetFrame(position,sun,u+.001);
  assert.ok(Vector3.Distance(a.camera,b.camera)<.07);
  assert.ok(Vector3.Distance(a.target,b.target)<.07);
 }
});
test('fjord reveal starts near the wing and smoothly opens over sixteen seconds',()=>{
 assert.ok(fjordRevealOffset(0,0).length()>10);
 assert.ok(fjordRevealOffset(0,0).length()<12);
 assert.ok(fjordRevealOffset(16,0).length()>32);
 for(let t=0;t<22;t+=.01)assert.ok(Vector3.Distance(fjordRevealOffset(t+.01,0),fjordRevealOffset(t,0))<.08);
});
test('cloud reveal clears the 20 metre Arcus and opens smoothly',()=>{
 for(let u=0;u<=1;u+=.01){
  assert.ok(cloudEmergenceOffset(u).length()>24);
  assert.ok(cloudEmergenceOffset(u).length()<35,'maintain formation framing');
 }
 assert.ok(Vector3.Distance(cloudEmergenceOffset(0),cloudEmergenceOffset(1))<16,'smooth expanding reveal');
});
test('crossing pass preserves separation and passes across the field of view',()=>{
 assert.ok(crossingGliderPose(0).offset.x<0);
 assert.ok(crossingGliderPose(12).offset.x>0);
 for(let t=0;t<=12;t+=.1)assert.ok(crossingGliderPose(t).offset.length()>40);
});
