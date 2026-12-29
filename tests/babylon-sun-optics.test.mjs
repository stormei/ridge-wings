import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {createSunOptics,solarRadius} from '../src/rendering/babylon/sun-optics.js';

function close(a,b){
 assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
}

test('solar UV agrees with camera projection through bank, zoom and floating origin changes',()=>{
 sample.sourceScene();
 const optics=createSunOptics();
 const camera=new PilotCamera(55,1.6,.035,80000);
 sample.viewOffset(camera,1920,1080,37,49,1800,970);
 for(const roll of [0,-.8,2.2]){
  sample.Quaternion.RotationYawPitchRollToRef(1.1,.31,roll,camera.quaternion);
  const sun=new Vector3(.19,.08,-1).normalize().applyRotationQuaternionInPlace(camera.quaternion);
  for(const zoom of [1,1.8]){
   camera.fov=360/Math.PI*Math.atan(Math.tan(55*Math.PI/360)/zoom);
   camera.updateProjectionMatrix();
   for(const distance of [0,105000]){
    camera.position.set(distance,2000,-distance*.7);
    camera.updateMatrixWorld();
    optics.update(camera,sun,true,true);
    const expected=sample.project(sun.scale(1000).add(camera.position),camera);
    close(optics.disc.x,(1+expected.x)/2);
    close(optics.disc.y,(1+expected.y)/2);
    close(optics.disc.z*optics.view.x,solarRadius);
    close(optics.disc.w*optics.view.y,solarRadius);
   }
  }
 }
});

test('the solar diameter is angular, and a source leaving the view clears the previous frame',()=>{
 sample.sourceScene();
 const optics=createSunOptics();
 const camera=new PilotCamera(60,1.6,1,80000);
 const sun=new Vector3(0,0,-1);
 optics.update(camera,sun,true,true);
 close(2*optics.disc.w,solarRadius/Math.tan(Math.PI/6));
 close(optics.disc.w,optics.disc.z*camera.aspect);
 const width=optics.disc.z;
 camera.fov=360/Math.PI*Math.atan(Math.tan(Math.PI/6)/2);
 camera.updateProjectionMatrix();
 optics.update(camera,sun,true,true);
 close(optics.disc.z,2*width);
 for(const source of [undefined,new Vector3(0,0,1),new Vector3(1,0,0),new Vector3(2,0,-1),new Vector3(0,-1,-1)]){
  optics.update(camera,sun,true,true);
  assert.ok(optics.disc.z>0);
  optics.update(camera,source,true,true);
  assert.deepEqual(optics.disc.asArray(),[0,0,0,0]);
 }
 optics.update(sample.ortho(),sun,true,true);
 assert.equal(optics.disc.z,0);
});

test('only external aircraft views use camera ghosts, cockpit scatter survives flare toggle',()=>{
 const optics=createSunOptics(),camera=new PilotCamera(56,1.6,1,80000);
 const sun=new Vector3(0,.1,-1).normalize();
 function mode(near,landscape,visible,flare){
  camera.near=near;
  camera.userData.landscapeOnly=landscape;
  optics.update(camera,sun,visible,flare);
  assert.ok(optics.disc.z>0);
  return optics.view.z;
 }
 assert.equal(mode(1,false,true,true),1);
 assert.equal(mode(1,false,true,false),0);
 assert.equal(mode(.035,false,true,true),-1);
 assert.equal(mode(.035,false,true,false),-1);
 assert.equal(mode(.035,true,true,true),0);
 assert.equal(mode(1,false,false,true),0);
});
