import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {projectSun,SUN_RADIUS,createSunGlare} from '../src/rendering/clouds/sun-glare.js';
test('solar diameter and projection remain angular, including zoom',()=>{
 assert.ok(SUN_RADIUS*2*180/Math.PI>.53&&SUN_RADIUS*2*180/Math.PI<.54);
 const camera=new THREE.PerspectiveCamera(60,2,.1,100);camera.updateMatrixWorld();
 const direction=new THREE.Vector3(.1,.1,-1).normalize();
 const wide=projectSun(camera,direction);assert.equal(wide.visible,true);
 camera.fov=30;camera.updateProjectionMatrix();
 const zoom=projectSun(camera,direction);assert.ok(zoom.uv.x>wide.uv.x);assert.ok(zoom.tangent<wide.tangent);
 assert.equal(projectSun(camera,new THREE.Vector3(0,.1,1).normalize()).visible,false);
 assert.equal(projectSun(camera,new THREE.Vector3(0,-1,-1).normalize()).visible,false);
});
test('glare derives visibility from composited HDR source, restoring render state',()=>{
 const glare=createSunGlare(),original={name:'original'},calls=[];
 assert.equal(glare.outputUniforms.cinematicFlare.value,0,'cinematic flare is opt-in');
 const renderer={autoClear:false,getRenderTarget:()=>original,setRenderTarget:x=>calls.push(x),render:()=>{}};
 const camera=new THREE.PerspectiveCamera(60,1,.1,100);camera.updateMatrixWorld();
 glare.update(renderer,new THREE.Texture(),camera,new THREE.Vector3(0,.1,-1).normalize());
 assert.equal(calls.at(-1),original);assert.equal(renderer.autoClear,false);
 assert.match(glare.fragmentShader,/tSunVisibility/);glare.dispose();
});
