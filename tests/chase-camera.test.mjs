import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {createChaseCamera} from '../src/flight/chase-camera.js';

const options={position:new Vector3(),heading:0,orbitYaw:0,orbitPitch:.3,distance:5,dt:1/60};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('close chase translates exactly with aircraft, even with uneven physics steps',()=>{
 const rig=createChaseCamera(),camera=new PerspectiveCamera();rig.update(camera,options);
 const offset=camera.position.clone(),rotation=camera.quaternion.clone();
 for(const [i,dt] of [1/30,1/144,.05,1/60].entries()){
  const position=new Vector3(100+i*.5,500+i*.13,-200-i*.7);
  rig.update(camera,{...options,position,dt});
  near(camera.position.clone().sub(position).distanceTo(offset),0);
  near(1-Math.abs(camera.quaternion.dot(rotation)),0);
 }
});
test('zoom preserves requested distance and world-up horizon',()=>{
 const rig=createChaseCamera(),camera=new PerspectiveCamera();
 for(const distance of [80,20,10,5,3]){
  rig.update(camera,{...options,distance,heading:1,orbitYaw:.8});
  near(camera.position.distanceTo(options.position),distance);
  assert.deepEqual(camera.up.toArray(),[0,1,0]);
 }
});
test('heading smoothing wraps across north without a full orbit',()=>{
 const rig=createChaseCamera(),camera=new PerspectiveCamera();
 rig.update(camera,{...options,heading:Math.PI*2-.01});const before=camera.position.clone();
 rig.update(camera,{...options,heading:.01});assert.ok(camera.position.distanceTo(before)<.1);
});
test('orbit smoothing is frame-rate independent',()=>{
 function simulate(fps){const rig=createChaseCamera(),camera=new PerspectiveCamera();rig.update(camera,options);for(let i=0;i<fps;i++)rig.update(camera,{...options,heading:1,orbitPitch:.6,dt:1/fps});return camera.position}
 near(simulate(30).distanceTo(simulate(144)),0);
});
test('reset discards stale chase angle after cockpit mode',()=>{
 const rig=createChaseCamera(),camera=new PerspectiveCamera();rig.update(camera,options);rig.reset();rig.update(camera,{...options,heading:Math.PI});
 assert.ok(camera.position.z<0);
});
