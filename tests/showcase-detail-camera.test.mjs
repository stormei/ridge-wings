import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {detailCameraFrame} from '../src/showcase/showcase-detail-camera.js';
test('detail camera stays outside the canopy with continuous transitions and unchanged aircraft reference',()=>{
 const eye=new THREE.Vector3(0,.7,2),original=eye.clone();
 for(const arcus of [false,true]){
  let previous=detailCameraFrame(eye,0,{arcus});
  for(let i=1;i<=4000;i++){
   const frame=detailCameraFrame(eye,i/4000,{arcus});
   assert.ok(frame.position.distanceTo(eye)>3);
   assert.ok(frame.position.y>eye.y+.9);
   assert.ok(frame.position.distanceTo(previous.position)<.04);
   assert.ok(frame.target.distanceTo(previous.target)<.01);
   previous=frame;
  }
 }
 assert.deepEqual(eye,original);
});
