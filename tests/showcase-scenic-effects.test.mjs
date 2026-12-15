import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {applyShowcaseCloudShadows} from '../src/showcase/showcase-cloud-shadows.js';
import {createVesselWake,makeVesselRoute,vesselPose} from '../src/showcase/showcase-vessels.js';
test('cloud shade patches standard lighting without replacing terrain hooks',()=>{
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader},time={value:0};
 applyShowcaseCloudShadows(shader,time);
 assert.equal(shader.uniforms.showcaseShadeTime,time);
 assert.ok(shader.vertexShader.includes('showcaseShadeWorld=(modelMatrix'));
 assert.ok(shader.fragmentShader.includes('reflectedLight.directDiffuse*=1.-.32*cloudShade'));
 assert.ok(shader.fragmentShader.includes('#include <map_fragment>'));
 time.value=20;assert.equal(shader.uniforms.showcaseShadeTime.value,20);
});
test('wake UV age increases aft, with no opaque depth write',()=>{
 const wake=createVesselWake(500,176);wake.updateMatrixWorld();
 const near=new THREE.Vector3(0,-250,0).applyMatrix4(wake.matrixWorld);
 const far=new THREE.Vector3(0,250,0).applyMatrix4(wake.matrixWorld);
 assert.ok(Math.abs(near.z)<1e-6);assert.ok(far.z<-499);
 assert.equal(wake.material.depthWrite,false);
 assert.ok(wake.material.fragmentShader.includes('float age=v.y'));
 wake.geometry.dispose();wake.material.dispose();
});
test('foam strength eases up from the terminal rather than popping on',()=>{
 const route=makeVesselRoute([{lat:62.7,lon:7.1},{lat:62.71,lon:7.12}]);
 assert.equal(vesselPose(route,30,1000).speedFactor,0);
 assert.ok(vesselPose(route,61,1000).speedFactor<.03);
 assert.equal(vesselPose(route,560,1000).speedFactor,1);
});
