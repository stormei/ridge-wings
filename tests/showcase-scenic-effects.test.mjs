import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {applyShowcaseCloudShadows} from '../src/showcase/showcase-cloud-shadows.js';
import {createVesselWake,makeVesselRoute,vesselPose} from '../src/showcase/showcase-vessels.js';
test('cloud shade patches standard lighting without replacing terrain hooks',()=>{
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <lights_fragment_end>'},time={value:0};
 applyShowcaseCloudShadows(shader,time);
 assert.equal(shader.uniforms.showcaseShadeTime,time);
 assert.ok(shader.vertexShader.includes('showcaseShadeWorld=(modelMatrix'));
 assert.ok(shader.fragmentShader.includes('reflectedLight.directDiffuse*=1.-.32*cloudShade'));
 assert.ok(shader.fragmentShader.includes('#include <map_fragment>'));
 time.value=20;assert.equal(shader.uniforms.showcaseShadeTime.value,20);
});
test('wake UV age increases aft, with no opaque depth write',()=>{
 const wake=createVesselWake(500,176);wake.updateWorld(Matrix.Identity());
 const near=Vector3.TransformCoordinates(new Vector3(0,-250,0),wake.world);
 const far=Vector3.TransformCoordinates(new Vector3(0,250,0),wake.world);
 assert.ok(Math.abs(near.z)<1e-6);assert.ok(far.z<-499);
 assert.equal(wake.material.depthWrite,false);
 assert.equal(wake.geometry.attributes.uv.getY(0),1);
 assert.equal(wake.geometry.attributes.uv.getY(49),0);
 wake.geometry.dispose();wake.material.dispose();
});
test('foam strength eases up from the terminal rather than popping on',()=>{
 const route=makeVesselRoute([{lat:62.7,lon:7.1},{lat:62.71,lon:7.12}]);
 assert.equal(vesselPose(route,30,1000).speedFactor,0);
 assert.ok(vesselPose(route,61,1000).speedFactor<.03);
 assert.equal(vesselPose(route,560,1000).speedFactor,1);
});
