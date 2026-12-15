import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,ShaderMaterial,Color,Vector3,Matrix4,PerspectiveCamera} from 'three';
import {CloudsEffect} from '@takram/three-clouds';
import {installScatteringSky,shadeCloudVolume,cloudDaylight} from '../src/atmosphere/flight-atmosphere.js';

test('main view and reflection capture share scattering textures and live sun geometry',()=>{
 const sun={value:new Vector3(0,1,0)};
 const sky=new Mesh(undefined,new ShaderMaterial({uniforms:{uSun:sun,uHorizon:{value:new Color()},uWarmHorizon:{value:new Color()},uGolden:{value:0}}}));
 const reflection=sky.clone(),frame=new Matrix4().makeTranslation(0,6360600,0);
 installScatteringSky(sky,reflection,{},frame,false);
 assert.equal(sky.material,reflection.material);assert.equal(sky.geometry,reflection.geometry);
 assert.equal(sky.material.sunDirection,sun.value);assert.ok(sky.material.worldToECEFMatrix.equals(frame));
 assert.equal(sky.material.moon,false);assert.equal(sky.material.sun,false);
 const shader={fragmentShader:sky.material.fragmentShader};sky.material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('vec3 sky=max(outputColor.rgb'));
 assert.ok(!shader.fragmentShader.includes('#include <mrt_'));
 sky.geometry.dispose();sky.material.dispose();
});
test('regional light responds independently to cloud layers and stays bounded',()=>{
 assert.deepEqual(cloudDaylight(1,0,0,0),{direct:1,diffuse:1});
 const clear=cloudDaylight(.25,0,0,1400),broken=cloudDaylight(.7,0,0,1400),overcast=cloudDaylight(1,.8,.5,1400);
 assert.ok(clear.direct>broken.direct&&broken.direct>overcast.direct&&overcast.direct>.1);
 assert.ok(overcast.diffuse>broken.diffuse&&broken.diffuse>clear.diffuse);
 assert.ok(cloudDaylight(0,0,1,0).direct>cloudDaylight(0,1,0,0).direct);
});
test('powder modulates direct light before the diffuse term on the installed clouds shader',()=>{
 const clouds=new CloudsEffect(new PerspectiveCamera());
 const shader=shadeCloudVolume(clouds.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(shader.indexOf('float backlit=')<shader.indexOf('radiance += skyIrradiance'));
 assert.ok(!shader.includes('radiance *= 1.0 - powderScale'));
 assert.throws(()=>shadeCloudVolume(''),/shader changed/);clouds.dispose();
});
