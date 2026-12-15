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

import {PerspectiveCamera,Vector3} from 'three';
import {renderSceneryPass} from '../src/rendering/foreground-composite-policy.js';
test('cockpit water uses exterior depth precision and restores lens and inverse for glass',()=>{
 for(const near of [.035,.055]){
  const camera=new PerspectiveCamera(68,1.8,near,500000);
  const lens=camera.projectionMatrix.clone(),inverse=camera.projectionMatrixInverse.clone();
  const depthGap=()=>Math.abs(new Vector3(0,0,-5000).project(camera).z-new Vector3(0,0,-5001).project(camera).z);
  const originalGap=depthGap();
  renderSceneryPass(camera,true,()=>{assert.equal(camera.near,1);assert.ok(depthGap()>originalGap*18);});
  assert.equal(camera.near,near);assert.ok(camera.projectionMatrix.equals(lens));assert.ok(camera.projectionMatrixInverse.equals(inverse));
  assert.throws(()=>renderSceneryPass(camera,true,()=>{throw Error('capture interrupted');}));
  assert.equal(camera.near,near);
 }
});

import {DirectionalLight,Matrix4,Mesh,MeshStandardMaterial,Vector4} from 'three';
import {createAircraftShadowReceivers} from '../src/aircraft/aircraft-shadow-receiver.js';

test('cockpit shadow coordinates stay sub-texel accurate while moving over Molde',()=>{
 const view=new PerspectiveCamera(),sun=new DirectionalLight();
 const mesh=new Mesh(undefined,new MeshStandardMaterial());mesh.receiveShadow=true;
 createAircraftShadowReceivers(view)(mesh,sun);
 const shader={uniforms:{},vertexShader:'#include <shadowmap_vertex>'};
 mesh.material.onBeforeCompile(shader,{});
 assert.match(shader.vertexShader,/aircraftEyeToShadow\*\(mvPosition/);
 const point=new Vector4(.142,.23,-.40,1),single=new Matrix4();
 for(let i=0;i<90;i++){
  view.position.set(-45000+i*.412,550,49000-i*.249);view.rotation.z=i*.006;
  view.updateMatrixWorld();view.layers.set(1);
  sun.position.copy(view.position).add(new Vector3(12,23,-16));sun.target.position.copy(view.position);
  sun.position.x+=.02;sun.updateMatrixWorld();sun.target.updateMatrixWorld();
  sun.shadow.camera.left=-1.1;sun.shadow.camera.right=1.1;sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.updateMatrices(sun);
  mesh.material.onBeforeRender({},null,view);
  assert.equal(shader.uniforms.aircraftShadowActive.value,true);
  single.fromArray(Float32Array.from(shader.uniforms.aircraftEyeToShadow.value.elements));
  const actual=point.clone().applyMatrix4(single);
  const expected=point.clone().applyMatrix4(view.matrixWorld).applyMatrix4(sun.shadow.matrix);
  assert.ok(Math.abs(actual.x-expected.x)*2048<.01);
 }
 mesh.material.onBeforeRender({},null,new PerspectiveCamera());
 assert.equal(shader.uniforms.aircraftShadowActive.value,false);
 mesh.material.dispose();mesh.geometry.dispose();
});

test('sun and cockpit sky shadows retain separate eye-space matrices',()=>{
 const view=new PerspectiveCamera(),sun=new DirectionalLight(),sky=new DirectionalLight();
 const mesh=new Mesh(undefined,new MeshStandardMaterial());mesh.receiveShadow=true;
 createAircraftShadowReceivers(view)(mesh,[sun,sky]);
 const shader={uniforms:{},vertexShader:'#include <shadowmap_vertex>'};mesh.material.onBeforeCompile(shader,{});
 assert.match(shader.vertexShader,/vDirectionalShadowCoord\[0\]=aircraftEyeToShadow\*/);
 assert.match(shader.vertexShader,/vDirectionalShadowCoord\[1\]=aircraftEyeToShadow1\*/);
 assert.match(shader.vertexShader,/#if NUM_DIR_LIGHT_SHADOWS > 1/);
 assert.doesNotMatch(shader.vertexShader,/#endif[^\n\r]/,'preprocessor directives must end before closing shader blocks');
 view.position.set(45000,300,-49000);view.layers.set(1);view.updateMatrixWorld();
 for(const [i,light]of [sun,sky].entries()){
  light.position.copy(view.position).add(new Vector3(i?2:10,8,5));light.target.position.copy(view.position);
  light.updateMatrixWorld();light.target.updateMatrixWorld();light.shadow.updateMatrices(light);
 }
 mesh.material.onBeforeRender({},null,view);
 for(const [i,light]of [sun,sky].entries()){
  const name='aircraftEyeToShadow'+(i||''),actual=new Vector4(.2,.1,-.5,1).applyMatrix4(shader.uniforms[name].value);
  const expected=new Vector4(.2,.1,-.5,1).applyMatrix4(view.matrixWorld).applyMatrix4(light.shadow.matrix);
  assert.ok(actual.distanceTo?actual.distanceTo(expected)<1e-6:Math.abs(actual.x-expected.x)<1e-6);
 }
 mesh.material.dispose();mesh.geometry.dispose();
});
