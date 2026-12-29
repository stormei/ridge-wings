import {groundStyle} from '../src/scenery/airfield/ground.js';
import {clamp} from '../src/scenery/terrain/terrain-math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {cliffGeology,legacyCliffGeology} from '../src/rendering/babylon/cliff-geology.js';

test('M21 retains M20 texture reads and restores M20 independently of M19',async t=>{
 const saved=globalThis.location;
 t.after(()=>{if(saved===undefined)delete globalThis.location;else globalThis.location=saved;});
 globalThis.location={search:'?scenery21=0'};
 const m20=await import('../src/rendering/babylon/bjorli-ground.js?test-m20');
 assert.ok(m20.scenery20&&!m20.scenery21);
 assert.ok(m20.groundWGSL.includes(legacyCliffGeology));
 assert.doesNotMatch(m20.groundWGSL,/wallCover|weathering/);
 const reads=s=>s.match(/cliffPlanes\(|textureSample\w*\(/g);
 assert.deepEqual(reads(cliffGeology),reads(legacyCliffGeology));
});

test('M21 masks all nadir photo paths on vertical terrain and keeps plain tiles independent',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const ground of [false,true])for(const blend of [false,true]){
  if(!ground&&!blend)continue;
  const tile=new PBRMaterial('ring',scene);
  Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const userData={clipMin:{},...(blend?{terrainBlend:{}}:{}),...(ground?{groundTextures:{},forestRelief:{}}:{})};
  installSurfaceEffects(tile,groundStyle({userData}),null,x=>x);
  const plugin=tile.pluginManager.getPlugin('FlightTerrain'+(ground?'Ground':'')+(blend?'Blend':''));
  const code=plugin.getCustomCode('fragment');
  const fragment=code.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
  assert.equal(fragment.includes('terrainPhotoRGB=mix(terrainPhotoRGB,surfaceAlbedo,wallCover)'),ground&&blend);
  if(!ground){
   assert.doesNotMatch(Object.values(code).join(''),/wallCover|steepWall/);
   continue;
  }
  assert.match(fragment,/cross\(geoDx,geoDy\)[\s\S]*1\.-smoothstep\(\.12,\.39,geometricN.y\)/);
  assert.match(fragment,/orientation=facing\*vec3f\(1\.,1\.-steepWall,1\.\)/);
  assert.match(fragment,/photoWeight\*=1\.-wallCover;[\s\S]*let photoResidual=/);
  assert.match(fragment,/faceMix=max\(wallCover,/);
  assert.match(Object.values(code).join(''),/roughness=mix\(roughness,clamp\([^)]*weathering[^)]*cutting[^)]*\),wallCover\)/);
 }
});
