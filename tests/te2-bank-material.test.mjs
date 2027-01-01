import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {surface} from './fixtures/render-source.mjs';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {bankFragment,cobblesWGSL} from '../src/rendering/babylon/rauma-banks.js';

function rockShader(t,sculpt){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 const material=new PBRMaterial('shore',scene);
 Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const source=surface({userData:{weatheredStone:true,te2Stone:sculpt}});
 installSurfaceEffects(material,source,null,v=>v);
 const plugin=material.pluginManager.getPlugin(sculpt?'ENLBRiverStone':'WeatheredStone');
 assert.ok(plugin);
 assert.equal(plugin.getCustomCode('vertex'),null);
 return plugin.getCustomCode('fragment');
}

test('the M2 opaque stone batch keeps the original outside the reference square',t=>{
 const base=rockShader(t,false),variant=rockShader(t,true);
 assert.equal(base.CUSTOM_FRAGMENT_DEFINITIONS,undefined);
 assert.match(variant.CUSTOM_FRAGMENT_DEFINITIONS,/fn groundNoise/);
 assert.doesNotMatch(base.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/stoneZone/);
 const code=variant.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.match(code,/smoothstep\(0\.,35\.,500\.-max\(abs\(rockP\.x\),abs\(rockP\.z\)\)\)/);
 assert.match(code,/if\(stoneZone<1\.\)\{\s*let band=/);
 assert.match(code,/if\(stoneZone>0\.\)[\s\S]+mix\(surfaceAlbedo,grain,stoneZone\)/);
 assert.doesNotMatch(code.slice(code.indexOf('if(stoneZone>0.')),/sin\(|cos\(|textureSample/);
});

test('the graded shingle keeps all three projected gravel taps and shared optical cobbles',()=>{
 const baseline=bankFragment(true),sculpted=bankFragment(true,true);
 assert.doesNotMatch(baseline,/bankWeight|fineSediment/);
 for(const code of [baseline,sculpted]){
  assert.equal((code.match(/textureSampleGrad\(field_gravel,/g)??[]).length,3);
  assert.ok(code.includes(cobblesWGSL));
  assert.equal((code.match(/textureSampleLevel\(lakeMask,/g)??[]).length,1);
 }
 assert.match(sculpted,/smoothstep\(0\.,35\.,500\.-max\(abs\(ground\.x\),abs\(ground\.y\)\)\)/);
 assert.match(sculpted,/scanP=stoneP\+scanWarp/);
 assert.match(sculpted,/mix\(oldSurface,.*bankWeight\)/);
});
