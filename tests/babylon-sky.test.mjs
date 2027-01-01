import {Vector3 as Point} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {FlightView} from '../src/rendering/babylon/camera.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {createBabylonSky,installCloudShadows,skyForScene} from '../src/rendering/babylon/sky.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as sample from './fixtures/render-source.mjs';
import {createCascadeRig} from '../src/rendering/babylon/cloud-resolve.js';
import {MeCloudShadow,meSunResolveWGSL} from '../src/rendering/babylon/as33-cloud.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {installMeShaders} from '../src/rendering/babylon/as33-shaders.js';
import {aircraftWeather} from '../src/aircraft/aircraft-weather.js';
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
 const horizon=skyPalette(.8).horizon.toGammaSpace(true);
 assert.deepEqual(scene.fogColor.asArray(),horizon.asArray());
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

test('local sky return reuses the scenery lookup and only terrain reads the photo residual',t=>{
 const {scene,sky}=fixture(t);
 scene.sceneryShadows={};
 for(const terrain of [false,true]){
  const material=new PBRMaterial(terrain?'field':'wall',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installCloudShadows(material,terrain);
  const code=material.pluginManager.getPlugin('FlightCloudShadows').getCustomCode('fragment');
  const light=Object.entries(code).find(([name])=>name.startsWith('!aggShadow'))[1];
  assert.equal(light.match(/(?:mountainBeam|groundCloudTransmission)\(/g).length,1);
  assert.match(light,/cloudBlocked=ridgeBeam-localBeam;[\s\S]*shadow\*=localBeam;[\s\S]*shadow\*=localVisibility;/);
  const shade=code.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION;
  assert.match(shade,/finalDiffuse=cloudShadeColour\(finalDiffuse,cloudBlocked\)/);
  assert.doesNotMatch(shade,/Specular|Emissive|Ambient|textureSample/);
  assert.equal(light.match(/sceneryTransmission\(/g).length,1);
  assert.match(light,/shadow\*=localVisibility;[\s\S]*numLights==1\.[\s\S]*info.diffuse\*=skyResponse/);
  assert.doesNotMatch(light,/info.specular/);
  assert.equal(light.includes('shadeDetail'),terrain);
 }
 delete scene.sceneryShadows;
 sky.dispose();
});

test('a roof receiver tracks the default sky and binds the cloud deck without a reflection pass',t=>{
 const {scene,sky}=fixture(t);
 scene.sceneryShadows={};
 const roof=new PBRMaterial('station',scene);
 Object.defineProperty(roof,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const userData={roofSurface:true,sceneryReceiver:true};
 installSurfaceEffects(roof,sample.surface({userData}),{receiveShadow:true},x=>x);
 const plugin=roof.pluginManager.getPlugin('RoofDaylight');
 const code=Object.values(plugin.getCustomCode('fragment')).join('');
 assert.match(code,/uniforms.shadowFar[\s\S]*cascadeTransmission/);
 const uniforms={};
 const buffer={updateFloat4:(key,...v)=>uniforms[key]=v};
 const sampleRoof=cover=>{
  sky.update({sunDirection,weather:{cover,base:1250,depth:970}});
  plugin.bindForSubMesh(buffer,scene);
  assert.deepEqual(uniforms.roofLayer.slice(0,2),[1250,970]);
  assert.ok(uniforms.roofSky.every(Number.isFinite));
  return uniforms.roofSky;
 };
 const clear=sampleRoof(0);
 assert.ok(clear[2]>0);
 assert.equal(uniforms.roofLayer[3],0);
 skyForScene(scene).atlas={};
 const overcast=sampleRoof(1);
 assert.ok(overcast[3]<clear[3]);
 assert.equal(uniforms.roofLayer[3],1);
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
 assert.ok(Object.values(code).some(s=>s.includes('ridgeBeam*groundCloudTransmission')));
 assert.deepEqual(bound.groundEye,[0,0,0,0]);
 assert.deepEqual(bound.cloudSolar.slice(0,3),[0,.8,.6]);
 assert.ok(bound.cloudSolar[3]>0);
 sky.update({sunDirection,time:112,weather:{cover:0}});
 plugin.bindForSubMesh(buffer);
 assert.equal(bound.cloudSolar[3],0);
 terrain.dispose();
 sky.dispose();
});

test('Me projects the world aircraft position into the landscape atlas, preserving cirrus once',t=>{
 const {scene,sky}=fixture(t);
 const weather={base:1600,depth:1450,cover:.7,highCover:.4,highBase:6500};
 const camera=new PilotCamera(69,16/9,.01,80000);
 camera.position.set(40000,950,-21000);
 camera.updateMatrixWorld();
 const sun=new Point(0,.8,.6),rig=createCascadeRig();
 rig.update(new FlightView().sync(camera),sun,1e6-999000*sun.y);
 sky.update({sunDirection:sun,elevation:583,weather});
 const state=skyForScene(scene),lookup=new MeCloudShadow();
 state.matrices=rig.cascades.map(c=>c.matrix);
 state.atlas={};state.params={x:weather.base+weather.depth};
 const position=new Vector3(...camera.position.asArray());
 const {direct}=aircraftWeather({...weather,altitude:position.y,sunHeight:sun.y});
 lookup.update(state,position,direct);
 const projected=Vector3.TransformCoordinates(position,rig.cascades[0].matrix);
 assert.ok(Math.abs(lookup.uv.x-(.5+.5*projected.x))<1e-6);
 assert.ok(Math.abs(lookup.uv.y-(.5+.5*projected.y))<1e-6);
 const {x:span,y:near,z:far,w:gain}=lookup.light;
 assert.equal(near,state.solar.w);
 assert.equal(far,0);
 const exit=camera.position.add(sun.scale(span));
 const radius=6360000+583;
 assert.ok(Math.abs(Math.hypot(exit.x,exit.y+radius,exit.z)-radius-state.params.x)<1e-6);
 // In a clear gap the local term replaces the low-deck average.
 assert.ok(Math.abs(direct*gain-.92)<1e-6);
 const bindings={};
 lookup.bind({setVector4(name,v){bindings[name]=v.asArray();}});
 assert.deepEqual(bindings.meCloudUV,lookup.uv.asArray());
 assert.deepEqual(bindings.meCloudLight,lookup.light.asArray());
 sky.dispose();
});

test('Me blends cascade edges and clears stale shadow weights above, outside or without the map',()=>{
 const state={atlas:{},solar:{x:0,y:1,z:0,w:1},elevation:583,params:{x:3000},
  matrices:[Matrix.Translation(.94,0,0),Matrix.Identity()],parameters:{coverage:{z:0},baseM:{z:6500}}};
 const lookup=new MeCloudShadow(),p=new Vector3();
 lookup.update(state,p,1);
 assert.ok(Math.abs(lookup.light.y-.5)<1e-6);
 assert.equal(lookup.light.y+lookup.light.z,1);
 p.x=2;
 lookup.update(state,p,1);
 assert.equal(lookup.light.y+lookup.light.z,0);
 p.set(0,3001,0);
 lookup.update(state,p,1);
 assert.deepEqual(lookup.light.asArray(),[0,0,0,0]);
 p.y=0;
 for(const [field,direct] of [[state,undefined],[{...state,atlas:null},1],[{...state,solar:{y:1,w:0}},1]]){
  lookup.update(state,p,1);
  lookup.update(field,p,direct);
  assert.deepEqual(lookup.light.asArray(),[0,0,0,0]);
 }
});

test('Me opaque surfaces and glass share cloud transmission on their solar term',t=>{
 assert.match(meSunResolveWGSL,/var aircraftSun:texture_storage_2d<r32float,write>/);
 assert.match(meSunResolveWGSL,/light.y\*cascadeTransmission\(uv.xy,0.,light.x\)/);
 assert.match(meSunResolveWGSL,/light.z\*cascadeTransmission\(uv.zw,1.,light.x\)/);
 const {scene,sky}=fixture(t),panel={},pane={};
 scene.mePass={airframe:new WeakSet([panel])};
 for(const [mesh,name] of [[panel,'MeCapture'],[pane,'MeOptics']]){
  const material=new PBRMaterial(name,scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installMeShaders(material,{userData:{meComposite:mesh===pane}},mesh,t=>t);
  const effect=material.pluginManager.getPlugin(name),samplers=[];
  effect.getSamplers(samplers);
  assert.ok(samplers.includes('meCloudTransmission'));
  assert.ok(!samplers.includes('cloudAtlas'));
  const uniforms=effect.getUniforms().ubo.map(v=>v.name);
  assert.ok(!uniforms.includes('meCloudUV')&&!uniforms.includes('meCloudLight'));
  const shader=effect.getCustomCode('fragment');
  assert.match(shader.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/meLocalSun=textureLoad\(meCloudTransmission,vec2i\(0\),0\).r/);
  assert.doesNotMatch(shader.CUSTOM_FRAGMENT_DEFINITIONS,/fn meCloudGain/);
  if(mesh===pane){
   const composite=shader.CUSTOM_FRAGMENT_BEFORE_FOG;
   assert.match(composite,/meSolar\.rgb\*meLocalSun/);
   // Only the interior canopy should broaden the outdoor probe. Keep
   // the resolved cabin return and the instrument glass independent.
   assert.match(composite,/let cabinPane=kind==0\. && uniforms\.meProbe\.w>=0\.;/);
   assert.match(composite,/outdoorLight\(.*select\(radiusMe,1\.,cabinPane\)\)/);
   assert.match(composite,/interiorMe=panelReturn\(/);
  }
  material.dispose();
 }
 sky.dispose();
});

test('Me finishes restrict extra light returns to leather, baked surfaces and canopy reflections',t=>{
 const {scene,sky}=fixture(t);
 const seat={geometry:{attributes:{meDaylight:{}}}},paint={},pane={};
 scene.mePass={airframe:new WeakSet([seat,paint])};
 for(const mesh of [seat,paint,pane]){
  const material=new PBRMaterial('finish',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const userData=mesh===seat?{meFinish:{kind:'leather'}}:{meComposite:mesh===pane};
  installMeShaders(material,{userData},mesh,t=>t);
  const effect=material.pluginManager.getPlugin(mesh===pane?'MeOptics':'MeCapture');
  const shader=effect.getCustomCode('fragment');
  if(mesh===pane){
   const glass=shader.CUSTOM_FRAGMENT_BEFORE_FOG;
   assert.match(glass,/oblique\*interiorMe\.a/);
   assert.match(glass,/select\(1\.\+innerReturn\*\(1\.-grazing\),1\.,lens\)/);
  }else{
   const light=shader.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION;
   assert.equal(light.includes('meSunAndSheen.w'),mesh===seat);
   assert.equal(light.includes('if(meLight.a>0.)'),mesh===seat);
  }
  material.dispose();
 }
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

test('Me finishes compile only their own grain without per-vertex cloud lookups',t=>{
 const {scene,sky}=fixture(t),mesh={};
 scene.mePass={airframe:new WeakSet([mesh])};
 const kinds=['matte','leather','turned','flutes','print'];
 const markers=['.038*broad','let pressure=','let tool=','let angle='];
 for(const [index,kind] of kinds.entries()){
  const material=new PBRMaterial(kind,scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const print=kind==='print',axes=kind==='flutes';
  const userData=print?{mePointer:{}}:{meFinish:{kind}};
  installMeShaders(material,{userData},mesh,t=>t);
  const effect=material.pluginManager.getPlugin(print?'MePrint':'MeFinish');
  const vertex=effect.getCustomCode('vertex');
  assert.equal(vertex.CUSTOM_VERTEX_DEFINITIONS.includes('varying meX'),axes);
  const defines={};
  if(!print){
   effect.prepareDefines(defines);
   assert.equal(defines.ME_FINISH_KIND,index);
   const shader=Object.values(effect.getCustomCode('fragment')).join('\n');
   assert.deepEqual(markers.filter(m=>shader.includes(m)),[markers[index]]);
   assert.ok(shader.includes('let broad=meGrain('));
  }
  const capture=material.pluginManager.getPlugin('MeCapture');
  const sun=capture.getCustomCode('vertex'),shade=capture.getCustomCode('fragment');
  assert.doesNotMatch(sun.CUSTOM_VERTEX_MAIN_END,/meCloudGain|meCabinSun/);
  assert.match(shade.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/textureLoad\(meCloudTransmission/);
  material.dispose();
 }
 sky.dispose();
});

test('street direction and spacing reach all cloud passes and clear when condensation ends',t=>{
 const {scene,sky}=fixture(t);
 const focus={x:67000,z:53500};
 const cap={...focus,radius:180,cloud:1,base:1450,cloudTop:1800,cloudAngle:Math.PI/2,
  streetSpacing:4620,streetOrganization:.85};
 sky.setSoaringClouds([cap],focus,1450);
 const passes=['Cumulus','Reflected clouds','Cloud cascades'].map(name=>scene.getMeshByName(name).material);
 for(const material of passes){
  const [x,z,k,strength]=material.serialize().vectors4.street;
  assert.ok(Math.abs(x)<1e-6&&z===1);
  assert.equal(k,2*Math.PI/4620);
  assert.equal(strength,.85);
 }
 sky.setSoaringClouds([],focus,1450);
 for(const material of passes)assert.deepEqual(material.serialize().vectors4.street,[0,0,0,0]);
 sky.dispose();
});

test('Takram Vanilla switches eye, reflection and shadow together and restores the regional materials',t=>{
 const {scene,sky,uniforms}=fixture(t);
 const canvas={dataset:{}};
 t.mock.method(scene.getEngine(),'getRenderingCanvas',()=>canvas);
 const materials=['Cumulus','Reflected clouds','Cloud cascades'].map(name=>scene.getMeshByName(name).material);
 const paths=materials.map(m=>m.shaderPath);
 const weather={cover:.38,base:1600,depth:1450};
 const focus={x:0,z:0};
 sky.setSoaringClouds([{...focus,radius:180,cloud:1,cloudSupply:.7,base:1600,cloudTop:2070}],focus,1450);
 sky.update({sunDirection,weather});
 const original=uniforms(),textures=scene.textures.length;
 for(let i=0;i<2;i++){
  sky.update({sunDirection,weather:{...weather,comparison:'takram'}});
  assert.equal(canvas.dataset.cloudProfile,'vanilla');
  assert.deepEqual(uniforms().coverage,original.coverage);
  assert.equal(uniforms().march[3],0);
  for(const m of materials){
   assert.equal(m.serialize().floats.parcelWeight,0);
   assert.match(m.shaderPath.fragmentSource,/warped\*\.006/);
   assert.match(m.shaderPath.fragmentSource,/fullDepth\*\(250\.\/1450\.\)/);
   assert.equal(m.options.defines.filter(key=>key.startsWith('TAKRAM_VANILLA')).length,1);
  }
  sky.update({sunDirection,weather});
  assert.equal(canvas.dataset.cloudProfile,'regional');
  materials.forEach((m,j)=>assert.equal(m.shaderPath,paths[j]));
  assert.equal(scene.textures.length,textures);
 }
 sky.dispose();
});

test('M62 transports native weather, reuses all three Vanilla materials and restores the source map',t=>{
 const {scene,sky,clouds}=fixture(t);
 const passes=['Cumulus','Reflected clouds','Cloud cascades'].map(name=>scene.getMeshByName(name).material);
 const weather={cover:.48,base:1750,depth:1250,comparison:'takram'};
 const draw=()=>sky.update({sunDirection,weather,elevation:583});
 draw();
 const paths=passes.map(m=>m.shaderPath),textures=scene.textures.length;
 const texture=clouds.material.getActiveTextures().find(tex=>tex.getSize().width===512&&!tex.is3D);
 const updates=t.mock.method(texture,'update');
 const source={x:0,z:0,cloudRadius:800,cloudSupply:.8,cloud:.7,base:1750,cloudTop:2750};
 weather.comparison='thermal-map';
 sky.setSoaringClouds([source],source,weather.depth,weather.comparison);
 draw();
 draw();
 assert.equal(updates.mock.callCount(),1);
 const edited=updates.mock.calls[0].arguments[0].slice();
 for(const [i,m] of passes.entries()){
  assert.equal(m.shaderPath,paths[i]);
  assert.ok(m.getActiveTextures().includes(texture));
  assert.equal(m.serialize().floats.parcelWeight,0);
 }
 assert.equal(scene.textures.length,textures);
 weather.comparison='takram';
 draw();
 assert.equal(updates.mock.callCount(),2);
 const restored=updates.mock.calls[1].arguments[0];
 assert.notDeepEqual(edited,restored);
 for(let i=0;i<restored.length;i+=4){
  if(restored[i]!==assets.weather.data[i]||restored[i+1]!==assets.weather.data[i+1]||
     restored[i+2]!==edited[i+2]||restored[i+3]!==edited[i+3])assert.fail('Vanilla weather mismatch at '+i);
 }
 sky.dispose();
});

test('thermal-map keeps the overhead flight base at local altitude out to Molde',t=>{
 const {scene,sky,uniforms}=fixture(t);
 const weather={cover:.48,base:1750,depth:1250,comparison:'thermal-map'};
 const position={x:-50699.54,z:-56839.32};
 const draw=()=>sky.update({sunDirection,weather,elevation:583,position});
 draw();
 const [shell]=uniforms().baseM;
 assert.ok(shell>2200&&shell<2210);
 const local=Math.sqrt((6360000+583+shell)**2-position.x**2-position.z**2)-6360000-583;
 assert.ok(Math.abs(local-1750)<1e-6);
 for(const name of ['Cumulus','Reflected clouds','Cloud cascades']){
  const u=scene.getMeshByName(name).material.serialize().vectors4;
  assert.deepEqual(u.baseM,[shell,shell,6500,3500]);
  assert.equal(u.layer[0],shell);
 }
 weather.comparison='takram';
 draw();
 assert.equal(uniforms().baseM[0],1750);
 weather.comparison='thermal-map';
 position.x=position.z=0;
 draw();
 assert.equal(uniforms().baseM[0],1750);
 sky.dispose();
});

test('thermal-map corrects forecast heights per node and restores Vanilla on mode change',t=>{
 const {sky,uniforms}=fixture(t);
 const weather={comparison:'thermal-map',base:1750};
 const field={x:-100000,z:-100000,spacing:25000,
  points:Array.from({length:25},()=>({base:1600,depth:1100,low:.5,mid:0,high:0}))};
 const draw=()=>sky.update({sunDirection,weather,elevation:583,position:{x:-50000,z:-50000}});
 sky.setWeatherFronts(field);
 draw();
 // At the origin the bottom is unchanged. The most distant corner
 // raises the upper bound so no ray is clipped at the old ceiling.
 assert.equal(uniforms().baseM[1],1600);
 assert.ok(uniforms().depthM[1]>2660&&uniforms().depthM[1]<2680);
 assert.ok(field.points.every(v=>v.base===1600));
 weather.comparison='takram';
 draw();
 assert.equal(uniforms().depthM[1],1100);
 sky.dispose();
});

test('M63 uses the same local moisture for camera, mirror and shadows and restores M62',t=>{
 const {scene,sky,clouds}=fixture(t);
 const weather={comparison:'thermal-map',base:1750,depth:1250,cover:.48};
 const draw=()=>sky.update({sunDirection,weather,elevation:583});
 draw();
 const vanilla=clouds.material.shaderPath;
 const passes=['Cumulus','Reflected clouds','Cloud cascades'].map(name=>scene.getMeshByName(name).material);
 assert.equal(clouds.material._textures.moistWater,undefined);
 weather.comparison='moisture';
 draw();
 const texture=clouds.material._textures.moistWater;
 assert.ok(texture.is3D);
 const upload=t.mock.method(texture,'update',()=>{});
 const focus={x:0,z:0};
 const source={...focus,base:1750,cloudTop:2600,cloudRadius:640,cloud:.7,cloudSupply:.75,
  feeder:{weight:1},moistColumn:{...focus,base:1750,top:2600,feed:1,stored:.9,
   radius:160,temperature:14,pressure:82000,water:.0125}};
 sky.setSoaringClouds([source],focus,1250,weather.comparison);
 draw();draw();
 assert.equal(upload.mock.callCount(),1);
 assert.ok(upload.mock.calls[0].arguments[0].some(Boolean));
 for(const m of passes){
  assert.equal(m._textures.moistWater,texture);
  assert.match(m.shaderPath.fragmentSource,/textureSampleLevel\(moistWater,/);
  assert.equal(m.serialize().floats.parcelWeight,1);
 }
 source.moistColumn.feed=.5;
 sky.setSoaringClouds([source],focus,1250,weather.comparison);
 draw();
 for(const m of passes)assert.equal(m.serialize().floats.parcelWeight,.5);
 source.moistColumn.feed=0;
 sky.setSoaringClouds([source],focus,1250,weather.comparison);
 draw();
 for(const m of passes){
  const weight=m.serialize().floats.parcelWeight;
  assert.ok(weight>0&&weight<.001,'retain a remnant without lighting distant banks');
 }
 sky.setSoaringClouds([],focus,1250,weather.comparison);
 draw();
 assert.equal(clouds.material.serialize().floats.parcelWeight,0);
 weather.comparison='thermal-map';
 draw();
 assert.equal(clouds.material.shaderPath,vanilla);
 sky.dispose();
 assert.equal(texture.getInternalTexture(),null);
});

test('M7 uses the same sky moment on walls and terrain with or without local shadow maps',t=>{
 const {scene,sky}=fixture(t);
 for(const shadows of [false,true])for(const terrain of [false,true]){
  scene.sceneryShadows=shadows?{}:null;
  const material=new PBRMaterial('M7 receiver',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installCloudShadows(material,terrain);
  const plugin=material.pluginManager.getPlugin('FlightCloudShadows');
  const code=plugin.getCustomCode('fragment');
  const light=Object.entries(code).find(([name])=>name.startsWith('!aggShadow'))[1];
  assert.equal(plugin.getUniforms().ubo.filter(u=>u.name==='diffuseDome').length,1);
  assert.match(light,/normalW.y-1\./);
  assert.match(light,/sunward=dot\(normalW.xz,dome.xz\)/);
  assert.equal(light.includes('shadow=min(shadow,localBeam*(1.-groundCanopy.y))'),terrain);
  assert.equal(light.includes('sceneryTransmission('),shadows);
  assert.doesNotMatch(light,/textureSample|info.specular|surfaceAlbedo/);
  material.dispose();
 }
 delete scene.sceneryShadows;
 sky.dispose();
});
