import {cloudSource} from './fixtures/cloud-reference.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {shadeCloudVolume,cloudDaylight} from './fixtures/flight-atmosphere.js';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {createBabylonSky,skyForScene} from '../src/rendering/babylon/sky.js';

test('main and reflected clouds share texture inputs, local elevation and live sun geometry',async t=>{
 const engine=new NullEngine();
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const scene=new Scene(engine);
 const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
 const sky=createBabylonSky(scene,assets);
 t.after(()=>{sky.dispose();engine.dispose();});
 const state=skyForScene(scene);
 for(const sunDirection of [Vector3.Up(),new Vector3(.8,.6,0)]){
  sky.update({sunDirection,elevation:600,altitude:850});
  const main=state.sky.material.serialize();
  const reflected=state.reflected.material.serialize();
  assert.deepEqual(main.vectors3.sun,sunDirection.asArray());
  assert.deepEqual(reflected.vectors3.sun,main.vectors3.sun);
  assert.equal(reflected.floats.datum,600);
  const textures=state.reflected.material.getActiveTextures();
  assert.ok(textures.length>0);
  for(const texture of textures)assert.ok(scene.getMeshByName('Cumulus').material.hasTexture(texture));
 }
});
test('regional light responds independently to cloud layers and stays bounded',()=>{
 assert.deepEqual(cloudDaylight(1,0,0,0),{direct:1,diffuse:1});
 const clear=cloudDaylight(.25,0,0,1400),broken=cloudDaylight(.7,0,0,1400),overcast=cloudDaylight(1,.8,.5,1400);
 assert.ok(clear.direct>broken.direct&&broken.direct>overcast.direct&&overcast.direct>0&&overcast.direct<.05);
 assert.ok(overcast.diffuse<broken.diffuse&&broken.diffuse<clear.diffuse);
 assert.ok(overcast.diffuse>.45&&overcast.diffuse>10*overcast.direct);
 for(const depth of [150,1400]){
  let last=Infinity;
  for(let i=0;i<=100;i++){
   const {direct,diffuse}=cloudDaylight(i/100,0,.18,depth);
   assert.ok(direct+diffuse<=last+1e-10);
   last=direct+diffuse;
  }
 }
 assert.ok(cloudDaylight(0,0,1,0).direct>cloudDaylight(0,1,0,0).direct);
});
test('powder modulates direct light before the diffuse term on the reference cloud shader',()=>{
  const shader=shadeCloudVolume(cloudSource);
 assert.ok(shader.indexOf('float backlit=')<shader.indexOf('radiance += skyIrradiance'));
 assert.ok(!shader.includes('radiance *= 1.0 - powderScale'));
 assert.throws(()=>shadeCloudVolume(''),/shader changed/);
});
