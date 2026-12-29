import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseRidgeRoute,ridgePose} from '../src/showcase/showcase-ridge.js';
test('ridge shot maintains clearance and smoothly opens the camera',()=>{
 const ground=(x,z)=>1100+500*Math.exp(-x*x/900000);
 const route=chooseRidgeRoute(ground);
 let previous=null;
 for(let t=0;t<=40;t+=.1){
  const p=ridgePose(route,t,40);
  assert.ok(p.position.y-ground(p.position.x,p.position.z)>=649);
  assert.ok(p.camera.y-ground(p.camera.x,p.camera.z)>=649);
  assert.ok(p.camera.y-p.position.y<=32,'retain a shallow panorama angle');
  if(previous)assert.ok(Vector3.Distance(p.camera,previous)<5);
  previous=p.camera;
 }
 const a=ridgePose(route,0,40),b=ridgePose(route,40,40);
 assert.ok(Vector3.Distance(a.camera,a.position)<30,'opening follows behind the aircraft');
 assert.ok(Vector3.Distance(a.camera,a.position)>10,'camera remains clear of the airframe');
 assert.ok(Vector3.Distance(b.camera,b.position)>Vector3.Distance(a.camera,a.position));
 assert.ok(Vector3.Distance(b.camera,b.position)>65,'ending reveals the valley');
 assert.ok(Vector3.Distance(b.camera,b.position)<80,'keep the aircraft identifiable');
 assert.ok(Vector3.Dot(a.camera.subtract(a.position),a.forward)<0,'camera starts behind');
});
