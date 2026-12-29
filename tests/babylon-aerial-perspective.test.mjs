import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as sample from './fixtures/render-source.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {atmosphere,loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {aerosolPerKm,aerialWGSL} from '../src/rendering/babylon/aerial-perspective.js';

test('aerosol coefficients preserve clear-air extinction and the flight visibility scale',()=>{
 assert.equal(aerosolPerKm(0),0);
 assert.equal(aerosolPerKm(1e-9),atmosphere.mieExtinction.y);
 for(const distanceKm of [10,45,95]){
  const extinction=atmosphere.rayleighScattering.y+aerosolPerKm(1.4/(distanceKm*1000));
  assert.ok(Math.abs(Math.exp(-extinction*distanceKm)-.05)<1e-8);
 }
});

test('enhanced terrain, scenery and tree crowns share one air path without a new sampler',async t=>{
 // The profile is read once during module evaluation, before effect creation.
 const previous=globalThis.location;
 let createFlightShader,installSurfaceEffects;
 try{
  globalThis.location={search:'?atmosphere=ultra'};
  ({createFlightShader,installSurfaceEffects}=await import('../src/rendering/babylon/flight-shaders.js'));
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
 const {createBabylonSky}=await import('../src/rendering/babylon/sky.js');
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const assets=await loadTakramAssets(async url=>{
  const b=await readFile(url);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 });
 const sky=createBabylonSky(scene,assets,{localBudget:true});
 sky.update({sunDirection:{x:0,y:.8,z:.6},elevation:583,altitude:900});
 scene.sceneryShadows={};
 function surface(userData,fog=true){
  const source=sample.surface({userData,fog});
  const material=new PBRMaterial('sample',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installSurfaceEffects(material,source,{receiveShadow:true},x=>x);
  return name=>material.pluginManager?.getPlugin(name);
 }
 const tile=surface({clipMin:{},groundTextures:{},forestRelief:{}});
 const pavement=surface({sceneryReceiver:true});
 for(const plugin of [tile,pavement]){
  const air=plugin('FlightSceneryAir'),defs={FOG:true};
  assert.ok(plugin('FlightCloudShadows'));
  air.prepareDefines(defs);
  assert.equal(defs.FOG,false);
  const calls=[];
  air.bindForSubMesh({updateFloat4:(...args)=>calls.push(args)},scene);
  assert.equal(calls[0][4],aerosolPerKm(scene.fogDensity));
  assert.equal(air.getCustomCode('fragment').CUSTOM_FRAGMENT_DEFINITIONS,aerialWGSL);
 }
 assert.doesNotMatch(aerialWGSL,/textureSample|sampler/);
 assert.doesNotMatch(tile('FlightTerrainGround').getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_FOG,/opticalDepth/);
 assert.ok(!surface({sceneryReceiver:true},false)('FlightSceneryAir'));
 assert.ok(!surface({})('FlightSceneryAir'));
 const uniforms={palette:{value:Array(8).fill({r:1,g:1,b:1})}};
 for(const LEVEL of [0,1,2,3,4]){
  const source={name:'RidgeWings vegetation test',defines:{LEVEL},uniforms};
  const {material}=createFlightShader(scene,source,null,x=>x);
  const fragment=material.shaderPath.fragmentSource;
  assert.equal(fragment.includes(aerialWGSL),LEVEL!==4);
  assert.equal(fragment.includes('uniforms.directionalSky'),LEVEL!==4);
  assert.doesNotMatch(fragment,/fogDensity/);
 }
 sky.dispose();
});
