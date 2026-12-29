import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {photoDetailWGSL} from '../src/rendering/babylon/bjorli-ground.js';

function tile(t,variant,userData){
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 const material=new PBRMaterial('tile',new Scene(engine));
 Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const source=sample.surface({userData:{clipMin:{},...userData}});
 installSurfaceEffects(material,source,null,x=>x);
 const plugin=material.pluginManager.getPlugin('FlightTerrain'+variant);
 const samplers=[];
 plugin.getSamplers(samplers);
 return {samplers,code:plugin.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_LIGHTS};
}

test('standard Bjorli recovers photo luminance after local material scans, with no new bindings',t=>{
 const {samplers,code}=tile(t,'Ground',{groundTextures:{},forestRelief:{}});
 assert.deepEqual(samplers,['crownRelief','field_mask','field_color','field_grass','field_gravel','field_normal','field_arm']);
 assert.ok(code.includes(photoDetailWGSL));
 assert.match(code,/var photoWeight=1\.;/);
 assert.match(code,/naturalSurface=allow\*\(1\.-verge\)/);
 assert.match(code,/paint\*\.95,scan\*\.86\);[\s\S]*let recovery=scan\*\.86;[\s\S]*let photoResidual=/);
 assert.equal(photoDetailWGSL.match(/textureSample/g).length,1);
 assert.match(photoDetailWGSL,/if\(footprint<17\. && dist>6\.[^)]*uniforms.runwaySize.w>0\.\)/);
 assert.match(photoDetailWGSL,/photoResidual\*detailAmount\*\(1\.-recovery\)\*photoWeight\*interior\*naturalSurface/);
});

test('detail follows the incoming photo weight and stays off tiles without ground materials',t=>{
 const blend=tile(t,'GroundBlend',{terrainBlend:{},groundTextures:{},forestRelief:{}});
 assert.match(blend.code,/mix\(coarse.rgb,surfaceAlbedo,weight\);\s*photoWeight=weight;/);
 assert.ok(blend.code.indexOf('photoWeight=weight;')<blend.code.indexOf(photoDetailWGSL));
 const plain=tile(t,'Blend',{terrainBlend:{}});
 assert.doesNotMatch(plain.code,/photoWeight|photoResidual/);
});
