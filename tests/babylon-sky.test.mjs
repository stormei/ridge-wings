import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {createBabylonSky,installCloudShadows} from '../src/rendering/babylon/sky.js';
import {cloudDaylight,skyPalette} from '../src/rendering/clouds/sky-colour.js';

import {readFile} from 'node:fs/promises';
import {loadTakramAssets,createSkyProbe} from '../src/rendering/babylon/takram.js';

const assets=await loadTakramAssets(async url=>{
 const bytes=await readFile(url);
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
});

test('exported reference fields retain the procedural grid and independent channels',async()=>{
 for(const [field,size] of [[assets.weather,512],[assets.turbulence,128]]){
  assert.equal(field.width,size);
  assert.equal(field.height,size);
  assert.equal(field.data.length,size*size*4);
  assert.ok(field.data.some((r,i,data)=>i%4===0&&r!==data[i+1]));
 }
 await assert.rejects(loadTakramAssets(async url=>{
  if(url.pathname.endsWith('/weather.bin'))return new ArrayBuffer(4);
  const bytes=await readFile(url);
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 }),/texture size for weather/);
});

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 // NullEngine only records 2D uploads. Keep all slices for the lifecycle
 // checks. Shader compilation and pixels are verified separately in WebGPU.
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const sky=createBabylonSky(scene,assets);
 const clouds=scene.getMeshByName('Cumulus');
 const uniforms=()=>clouds.material.serialize().vectors4;
 return {scene,sky,clouds,uniforms};
}

const sunDirection={x:0,y:.8,z:.6};

test('Takram atmosphere, cloud shape and erosion use independent 3D textures',t=>{
 const {scene,sky,clouds}=fixture(t);
 const atmosphere=scene.getMeshByName('Flight atmosphere');
 assert.equal(atmosphere.material.needAlphaBlending(),false);
 assert.equal(clouds.material.needAlphaBlending(),false);
 for(const mesh of [atmosphere,clouds]){
  assert.equal(mesh.material.options.shaderLanguage,ShaderLanguage.WGSL);
  assert.equal(mesh.material.disableDepthWrite,true);
  assert.equal(mesh.isPickable,false);
 }
 const [scattering]=atmosphere.material.getActiveTextures();
 assert.equal(scattering.is3D,true);
 assert.equal(scattering.getSize().width,256);
 assert.deepEqual(clouds.material.getActiveTextures().filter(t=>t.is3D).map(t=>t.getSize().width),[128,128,32,256]);
 const reflected=scene.getMeshByName('Reflected clouds');
 for(const key of ['scattering','flightTransmission','skyFlux']){
  assert.ok(clouds.material._textures[key]);
  assert.equal(clouds.material._textures[key],reflected.material._textures[key]);
 }
 assert.equal(clouds.material._textures.scattering,scattering);
 assert.equal(clouds.material._textures.turbulence.getInternalTexture().generateMipMaps,true);
 assert.equal(clouds.material._textures.localWeather.getInternalTexture().generateMipMaps,false);
 const weather={cover:.8,midCover:.4,highCover:.12,depth:1750,visibility:95};
 const {direct,diffuse}=sky.update({sunDirection,weather});
 assert.deepEqual({direct,diffuse},cloudDaylight(.8,.4,.12,1750));
 assert.equal(scene.fogDensity,1.4/95000);
 const horizon=skyPalette(.8).horizon.convertLinearToSRGB();
 assert.deepEqual(scene.fogColor.asArray(),horizon.toArray());
 const night=sky.update({sunDirection:{x:0,y:-.8,z:.6},weather:{depth:0,highCover:0,visibility:20}});
 assert.equal(night.daylight,0);
 assert.ok(scene.fogColor.r<horizon.r);
 assert.ok(scene.fogDensity>1.4/95000);
 assert.equal(clouds.isVisible,false);
 sky.dispose();
 assert.equal(scene.meshes.length,0);
 assert.equal(scene.materials.length,0);
 assert.equal(scene.textures.length,0);
});

test('thermal influence uses the airport datum, physical depth and cloud mode',t=>{
 const {sky,uniforms}=fixture(t);
 const focus={x:14000,z:-24500},source={...focus,radius:200,cloud:1,base:1600,cloudTop:2200};
 const weather={comparison:'soaring',cover:.4};
 assert.equal(sky.setSoaringClouds([source,{...source,x:0,z:0}],focus,1450),1);
 sky.update({sunDirection,weather});
 const {bounds,march}=uniforms();
 assert.ok(march[3]>0);
 assert.equal((focus.x-bounds[0])*bounds[2],.5);
 assert.equal((focus.z-bounds[1])*bounds[3],.5);
 sky.update({sunDirection,weather:{...weather,comparison:'conditions'}});
 assert.equal(uniforms().march[3],0);
 assert.equal(sky.setSoaringClouds([{...source,cloudTop:1600}],focus,1450),0);
 sky.update({sunDirection,weather});
 assert.equal(uniforms().march[3],0);
 sky.dispose();
});

test('wind changes integrate east/south drift without moving clouds on a paused frame',t=>{
 const {sky,uniforms}=fixture(t);
 const weather={windFrom:270,windKts:10,quality:'cinematic'};
 sky.update({sunDirection,weather,time:2000});
 sky.update({sunDirection,weather,time:2002});
 const {wind,march}=uniforms();
 assert.ok(Math.abs(wind[0]-10.28888)<1e-6);
 assert.ok(Math.abs(wind[1])<1e-6);
 const changed={...weather,windFrom:0,rendering:'performance'};
 sky.update({sunDirection,weather:changed,time:2002});
 assert.deepEqual(uniforms().wind.slice(0,2),wind.slice(0,2));
 assert.ok(uniforms().march[0]<march[0]);
 sky.update({sunDirection,weather:changed,time:2003});
 assert.ok(Math.abs(uniforms().wind[1]-5.14444)<1e-6);
 sky.dispose();
});

test('terrain shadows sample the visible cloud field, sunlight and wind',t=>{
 const {scene,sky,clouds}=fixture(t);
 const terrain=new PBRMaterial('terrain',scene);
 Object.defineProperty(terrain,'shaderLanguage',{value:ShaderLanguage.WGSL});
 installCloudShadows(terrain);
 const plugin=terrain.pluginManager.getPlugin('FlightCloudShadows');
 const bound={};
 const buffer={
  updateFloat4(name,...values){bound[name]=values;},
  setTexture(name,texture){bound[name]=texture;}
 };
 sky.setSoaringClouds([{x:10,z:35,radius:355,cloud:1}],{x:10,z:35},1900);
 const weather={base:1250,depth:1900,cover:.48,windFrom:180};
 sky.update({sunDirection,time:100,weather});
 sky.update({sunDirection,time:112,weather});
 const caster=scene.getMeshByName('Cloud cascades');
 const reflected=scene.getMeshByName('Reflected clouds');
 assert.equal(reflected.layerMask&scene.defaultRenderableLayerMask,0);
 assert.equal(reflected.material.needAlphaBlending(),true);
 for(const name of ['flightGuide','flightVolume','detailVolume','blueNoise']){
  assert.ok(reflected.material.hasTexture(clouds.material._textures[name]));
  assert.ok(caster.material.hasTexture(clouds.material._textures[name]));
 }
 const {state}=plugin;
 state.matrices=[{},{}];
 state.view={x:0,y:0,z:1,w:0};
 state.params={x:3150,y:1.25,z:5800,w:30000};
 state.atlas={};
 buffer.updateMatrix=(name,m)=>bound[name]=m;
 plugin.bindForSubMesh(buffer);
 assert.equal(bound.cloudAtlas,state.atlas);
 assert.equal(bound.shadowNear,state.matrices[0]);
 assert.equal(bound.shadowFar,state.matrices[1]);
 assert.deepEqual(bound.shadowParams,[3150,1.25,5800,30000]);
 const code=plugin.getCustomCode('fragment');
 assert.match(code.CUSTOM_FRAGMENT_DEFINITIONS,/transmission=mix/);
 assert.ok(Object.values(code).some(s=>s.includes('shadow*=groundCloudTransmission')));
 assert.deepEqual(bound.groundEye,[0,0,0,0]);
 assert.deepEqual(bound.cloudSolar.slice(0,3),[0,.8,.6]);
 assert.ok(bound.cloudSolar[3]>0);
 sky.update({sunDirection,time:112,weather:{cover:0}});
 plugin.bindForSubMesh(buffer);
 assert.equal(bound.cloudSolar[3],0);
 terrain.dispose();
 sky.dispose();
});

test('Takram sun transmission and sky probe follow MSL altitude and solar elevation',()=>{
 const probe=createSkyProbe(assets);
 const noon=probe.sample(sunDirection,1500);
 assert.ok(noon.sky.z>noon.sky.x*2 && noon.direct.b>1);
 const blue=noon.direct.b;
 assert.ok(probe.sample(sunDirection,6000).direct.b>blue);
 const low=probe.sample({x:0,y:.02,z:Math.sqrt(1-.02**2)},1500);
 assert.ok(low.direct.r>low.direct.b*5);
 const night=probe.sample({x:0,y:-1,z:0},1500);
 assert.equal(night.direct.r,0);
 assert.ok(night.sky.length()<1e-4);
 probe.dispose();
});

test('native red and green layers share the soaring base and decks can appear independently',t=>{
 const {sky,clouds,uniforms}=fixture(t);
 sky.update({sunDirection,weather:{base:1300,depth:1000,midCover:.55,highCover:.23,highBase:7000}});
 const u=uniforms();
 assert.deepEqual(u.baseM,[1300,1300,7000,3500]);
 assert.deepEqual(u.depthM,[550,1000,500,650]);
 assert.deepEqual(u.coverage.slice(2),[.23,.55]);
 sky.update({sunDirection,weather:{cover:0,depth:0,midCover:0,highCover:.4}});
 assert.equal(clouds.isVisible,true);
 assert.deepEqual(uniforms().scales,[0,0,.003,0]);
 sky.dispose();
});


test('Bjorli ray sampling follows the per-quality camera and solar step budget',t=>{
 const {sky,uniforms}=fixture(t);
 for(const [quality,steps,rayStep] of [
  ['low',200,[100,1040,1.013,100]],['medium',300,[50,450,1.01,180]],
  ['high',300,[50,320,1.005,180]],['cinematic',300,[35,320,1.004,100]]
 ]){
  sky.update({sunDirection,weather:{quality}});
  assert.equal(uniforms().march[0],steps);
  assert.deepEqual(uniforms().rayStep,rayStep);
 }
 sky.dispose();
});
