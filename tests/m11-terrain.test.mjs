import {groundStyle} from '../src/scenery/airfield/ground.js';
import {clamp} from '../src/scenery/terrain/terrain-math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {groundWGSL} from '../src/rendering/babylon/bjorli-ground.js';

test('the Bjorli reference shader drops fracture and meadow calculations without changing bindings',async()=>{
 const previous=globalThis.location;
 try{
  globalThis.location={search:'?terrainRealism=0'};
  const baseline=await import('../src/rendering/babylon/bjorli-ground.js?reference');
  assert.equal(baseline.terrainRealism,false);
  assert.doesNotMatch(baseline.groundWGSL,/rockyArea|meadowCover|rockGradient/);
  assert.match(baseline.groundWGSL,/normalW-gradient\);/);
  const maps=shader=>new Set(shader.match(/textureSample\w*\(\w+/g));
  assert.deepEqual(maps(groundWGSL),maps(baseline.groundWGSL));
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
});

test('the Bjorli PBR extension gates relief by material and excludes non-Bjorli terrain',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const local of [false,true]){
  const tile=new PBRMaterial('terrain',scene);
  Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const userData={clipMin:{},terrainBlend:{},...(local?{groundTextures:{},forestRelief:{}}:{})};
  installSurfaceEffects(tile,groundStyle({userData}),null,x=>x);
  const plugin=tile.pluginManager.getPlugin(local?'FlightTerrainGroundBlend':'FlightTerrainBlend');
  const code=plugin.getCustomCode('fragment');
  assert.equal(plugin.getCustomCode('vertex').CUSTOM_VERTEX_UPDATE_POSITION,undefined);
  if(!local){
   assert.doesNotMatch(Object.values(code).join('\n'),/rockyArea|meadowCover|rockGradient/);
   continue;
  }
  const surface=code.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
  assert.match(surface,/meadowCover=[^;]*naturalSurface\*season[^;]*uniforms.runwaySize.w/);
  assert.match(surface,/rockyArea=[^;]*frost\*exposed\*naturalSurface[^;]*footprint[^;]*uniforms.runwaySize.w/);
  assert.match(surface,/shadowRecovery=.*openRock\*rockyArea/);
  for(const plane of ['zy','xz','xy']){
   assert.ok(surface.includes(`textureSampleGrad(field_gravel,field_gravelSampler,outcrop.${plane},stoneDx.${plane},stoneDy.${plane})`));
  }
  assert.match(surface,/faceX\*planeWeight.x\+faceY\*planeWeight.y\+faceZ\*planeWeight.z/);
  assert.match(surface,/rockProfile=fracture\*[^;]+chips\*/);
  assert.match(surface,/dpdx\(rockProfile\)\*r1\+dpdy\(rockProfile\)\*r2/);
  assert.match(surface,/normalW-gradient-rockGradient\*reliefWeight/);
  const roughness=Object.values(code).find(s=>s.includes('var roughness:'));
  assert.match(roughness,/roughness=mix\(roughness,mix\(\.925,\.695,cliff\),rockyArea\*\.72\);\s*roughness=mix\(roughness,clamp\([^;]*\),wallCover\);\s*microSurface=/);
 }
});
