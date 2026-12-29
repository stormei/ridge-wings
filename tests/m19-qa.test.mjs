import {groundStyle} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {createBabylonSky,skyForScene} from '../src/rendering/babylon/sky.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {aerialShader} from '../src/rendering/babylon/aerial-perspective.js';

test('standard Bjorli path selects one air model across terrain and trees and honours the M18 switch',async t=>{
 const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
 const engine=new NullEngine();
 engine.createRawTexture3D=(data,w,h,d,...rest)=>engine.createRawTexture(data,w,h*d,...rest);
 const previous=globalThis.location;
 t.after(()=>{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
  engine.dispose();
 });
 for(const [query,enabled] of [['?location=bjorli',true],['?location=bjorli&scenery19=0',false]]){
  globalThis.location={search:query};
  // Re-evaluate the page-level shader selection on each simulated reload.
  const {installSurfaceEffects,createFlightShader}=await import('../src/rendering/babylon/flight-shaders.js'+query);
  const scene=new Scene(engine);
  const sky=createBabylonSky(scene,assets,{localBudget:true,terrainShadows:true});
  sky.update({sunDirection:{x:0,y:.6,z:.8},elevation:583,altitude:1000});
  // The standard aircraft pass reads the scene, not the landscape
  // shader bindings. Do not opt its cabin rig into directional skylight.
  const state=skyForScene(scene);
  assert.equal(state.directionalSky,undefined);
  assert.equal(state.skyTint,undefined);
  assert.equal(!!state.sceneryDirection,enabled);
  assert.equal(!!state.sceneryTint,enabled);
  const mesh=groundStyle({userData:{clipMin:{},coast:{}}});
  const tile=new PBRMaterial('coast',scene);
  Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installSurfaceEffects(tile,mesh,{receiveShadow:true},x=>x);
  const air=tile.pluginManager.getPlugin('FlightSceneryAir');
  assert.equal(!!air,enabled);
  const model=aerialShader(false,true);
  if(enabled)assert.equal(air.getCustomCode('fragment').CUSTOM_FRAGMENT_DEFINITIONS,model);
  const uniforms={palette:{value:Array(8).fill({r:1,g:1,b:1})}};
  const {material}=createFlightShader(scene,{name:'RidgeWings vegetation QA',defines:{LEVEL:1},uniforms},null,x=>x);
  assert.equal(material.shaderPath.fragmentSource.includes(model),enabled);
  sky.dispose();
  assert.equal(skyForScene(scene),undefined);
  scene.dispose();
 }
});
