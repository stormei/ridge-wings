import test from 'node:test';import assert from 'node:assert/strict';
import {hasVisibleForeground} from '../src/rendering/foreground-composite-policy.js';
test('hidden aircraft and its glass do not require foreground buffers',()=>{
 const aircraft={visible:false},glass={visible:true,parent:aircraft};assert.equal(hasVisibleForeground(aircraft,[glass]),false);
});
test('visible aircraft and independently visible glass retain compositing',()=>{
 assert.equal(hasVisibleForeground({visible:true}),true);assert.equal(hasVisibleForeground(null,[{visible:true}]),true);
});
test('hidden ancestor and empty scenes are handled without a false positive',()=>{
 assert.equal(hasVisibleForeground({visible:true,parent:{visible:false}}),false);assert.equal(hasVisibleForeground(null),false);
});

import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {PerformanceConfigurator} from '@babylonjs/core/Engines/performanceConfigurator.js';
import {shadowCoordinates} from '../src/aircraft/aircraft-shadow-receiver.js';
PerformanceConfigurator.SetMatrixPrecision(true);
import {renderSceneryPass} from '../src/rendering/foreground-composite-policy.js';
test('cockpit water uses exterior depth precision and restores lens and inverse for glass',()=>{
 for(const near of [.035,.055]){
  const camera=new InspectionCamera(68,1.8,near,500000);
  const lens=camera.projection.clone(),inverse=camera.inverseProjection.clone();
  const depthGap=()=>Math.abs(Vector3.TransformCoordinates(new Vector3(0,0,-5000),camera.projection).z-Vector3.TransformCoordinates(new Vector3(0,0,-5001),camera.projection).z);
  const originalGap=depthGap();
  renderSceneryPass(camera,true,()=>{assert.equal(camera.near,1);assert.ok(depthGap()>originalGap*18);});
  assert.equal(camera.near,near);assert.ok(camera.projection.equals(lens));assert.ok(camera.inverseProjection.equals(inverse));
  assert.throws(()=>renderSceneryPass(camera,true,()=>{throw Error('capture interrupted');}));
  assert.equal(camera.near,near);
 }
});

function exercise(count){
 const point=new Vector3(.142,.23,-.4),view=Matrix.Identity(),world=Matrix.Identity();
 const matrices=Array.from({length:count},()=>Matrix.Identity());
 const camera={getViewMatrix:()=>view,getWorldMatrix:()=>world};
 for(let i=0;i<90;i++){
  const eye=new Vector3(-45000+i*.412,550,49000-i*.249);
  Matrix.RotationZToRef(i*.006,world);
  world.setTranslation(eye);world.invertToRef(view);
  const aircraft=Matrix.Translation(eye.x+.21,eye.y+.15,eye.z-.3);
  for(let j=0;j<count;j++){
   const light=eye.add(new Vector3(j?2:12.02,23,-16));
   const shadow=Matrix.LookAtRH(light,eye,Vector3.Up()).multiply(Matrix.OrthoOffCenterRH(-1.1,1.1,-1.05,1.05,.5,80));
   const local=Matrix.Identity();
   shadowCoordinates(aircraft,camera,shadow,local,matrices[j]);
   const packed=m=>Matrix.FromArray(Float32Array.from(m.m));
   const actual=Vector3.TransformCoordinates(point,packed(local).multiply(packed(matrices[j])));
   const expected=Vector3.TransformCoordinates(Vector3.TransformCoordinates(point,aircraft),shadow);
   assert.ok(Vector3.Distance(actual,expected)*2048<.01);
  }
  if(count>1)assert.ok(!matrices[0].equals(matrices[1]));
 }
}
test('cockpit shadow coordinates stay sub-texel accurate while moving over Molde',()=>exercise(1));
test('sun and cockpit sky shadows retain separate eye-space matrices',()=>exercise(2));
