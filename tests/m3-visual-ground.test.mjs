import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {photoDetailWGSL} from '../src/rendering/babylon/bjorli-ground.js';
import {terrainGrainWGSL} from '../src/rendering/babylon/terrain-grain.js';
import {groundDetail,groundScans} from '../src/scenery/terrain/ground-scans.js';
import {clearingLightWGSL} from '../src/scenery/terrain/terrain-photo-reconstruction.js';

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
 return {samplers,code:plugin.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_LIGHTS,plugin,scene:material.getScene()};
}

test('regional terrain binds the three colour scans only when all are available',t=>{
 const pending=[];
 const loader={load(url,done){pending.push(done);return {url};}};
 const scans=groundScans(loader);
 assert.equal(groundScans(loader),scans);
 assert.equal(pending.length,3);
 assert.equal(scans.grass.value.colorSpace,'srgb');
 assert.equal(scans.gravel.value.tile,true);
 const {plugin,scene,code,samplers}=tile(t,'Scans',{groundScans:scans});
 assert.deepEqual(samplers,['field_grass','field_gravel','field_color']);
 assert.ok(code.includes(terrainGrainWGSL));
 assert.doesNotMatch(code,/field_mask|field_arm|crownRelief/);
 const maps={};
 const buffer={updateFloat(){},updateFloat2(){},updateFloat4(name,...v){maps[name]=v;},setTexture(name,tex){maps[name]=tex;}};
 pending[1]();
 plugin.bindForSubMesh(buffer,scene);
 assert.equal(maps.forestSun[3],0);
 pending[0]();
 plugin.bindForSubMesh(buffer,scene);
 assert.equal(maps.forestSun[3],0);
 pending[2]();
 plugin.bindForSubMesh(buffer,scene);
 assert.equal(maps.forestSun[3],1);
 assert.equal(maps.field_color,scans.color.value);
 assert.equal(maps.field_grass,scans.grass.value);
 assert.equal(maps.field_gravel,scans.gravel.value);
});

test('terrain grain is world locked across detailed and ordinary imagery rings',t=>{
 for(const [name,data] of [['Scans',{groundScans:{}}],['Ground',{groundTextures:{},forestRelief:{},groundScans:{}}]]){
  const {code,samplers}=tile(t,name+'Blend',{...data,terrainBlend:{}});
  assert.ok(code.indexOf(terrainGrainWGSL)>code.indexOf('photoWeight=weight;'));
  for(const map of ['field_grass','field_gravel','field_color'])assert.equal(samplers.filter(n=>n===map).length,1);
 }
 assert.match(terrainGrainWGSL,/pos=fragmentInputs.vPositionW/);
 assert.match(terrainGrainWGSL,/uniforms.airfieldPhoto<.5/);
 assert.doesNotMatch(terrainGrainWGSL,/textureSample\(|dpd[xy]\(surfaceAlbedo/);
 assert.ok(!tile(t,'Blend',{terrainBlend:{}}).code.includes(terrainGrainWGSL));
});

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

test('local scan detail stays on ground materials and shade detail follows both photo blends',t=>{
 const blend=tile(t,'GroundBlend',{terrainBlend:{},groundTextures:{},forestRelief:{}});
 assert.match(blend.code,/mix\(coarse.rgb,surfaceAlbedo,weight\);\s*photoWeight=weight;/);
 assert.ok(blend.code.indexOf('photoWeight=weight;')<blend.code.indexOf(photoDetailWGSL));
 const plain=tile(t,'Blend',{terrainBlend:{}});
 assert.doesNotMatch(plain.code,/photoResidual/);
 for(const {code} of [blend,plain]){
  assert.match(code,/photoWeight=weight;[\s\S]*shadeDetail=.*support\*photoWeight/);
  assert.match(code,/footprint<2\.5 && min\(inset.x,inset.y\)>0\. && uniforms.airfieldPhoto<\.5/);
  assert.match(code,/clamp\(residual,-\.18,\.18\)/);
 }
});

test('clearing correction follows the photo blend on both terrain paths before material detail',t=>{
 for(const ground of [false,true]){
  const {code}=tile(t,ground?'GroundBlend':'Blend',{terrainBlend:{},
   ...(ground?{groundTextures:{},forestRelief:{}}:{})});
  const repair=code.indexOf(clearingLightWGSL);
  assert.ok(repair>code.indexOf('mix(coarse.rgb,surfaceAlbedo,weight)'));
  assert.ok(repair<code.indexOf('var terrainPhotoRGB=surfaceAlbedo'));
  if(ground)assert.ok(repair<code.indexOf(photoDetailWGSL));
 }
 assert.match(clearingLightWGSL,/#ifdef ALBEDO/);
 assert.match(clearingLightWGSL,/uniforms.airfieldPhoto<.5/);
 assert.doesNotMatch(clearingLightWGSL,/forestSun|canopyBox|crownRelief/);
});

test('material transitions interpolate independent cover weights before colouring and roughness',t=>{
 for(const [name,data] of [['Ground',{groundTextures:{},forestRelief:{}}],['Scans',{groundScans:{}}]]){
  const {plugin,code}=tile(t,name,data);
  const vertex=plugin.getCustomCode('vertex').CUSTOM_VERTEX_MAIN_BEGIN;
  assert.match(vertex,/landPlants=.*abs\(vec4f\(1\.,2\.,3\.,4\.\)-zone\)/);
  assert.match(vertex,/landUse=.*abs\(vec2f\(5\.,6\.\)-zone\)/);
  assert.match(code,/transition\*\(\.72\*sod-\.42\*chips\)/);
  assert.doesNotMatch(JSON.stringify(plugin.getCustomCode('fragment')),/fragmentInputs\.landClass/);
 }
});

test('the linear relief field is optional and shared across detailed and ordinary flight tiles',t=>{
 let publish,requests=0;
 const loader={load(url,ready){requests++;publish=ready;return {url};}};
 const field=groundDetail(loader);
 assert.equal(field,groundDetail(loader));
 assert.equal(requests,1);
 assert.ok(field.value.tile);
 assert.notEqual(field.value.colorSpace,'srgb');
 const buffer={updateFloat(name,v){this[name]=v;},updateFloat2(){},updateFloat4(){},setTexture(name,v){this[name]=v;}};
 const regional=tile(t,'SubstrateScans',{groundScans:{},groundDetail:field});
 regional.plugin.bindForSubMesh(buffer,regional.scene);
 assert.equal(buffer.substrateReady,0);
 assert.notEqual(buffer.substrate,field.value);
 publish();
 regional.plugin.bindForSubMesh(buffer,regional.scene);
 assert.equal(buffer.substrateReady,1);
 assert.equal(buffer.substrate,field.value);
 const ground=Object.fromEntries(['mask','color','grass','gravel','normal','arm'].map(name=>[name,{value:{name}}]));
 ground.ready={value:true};
 const detailed=tile(t,'SubstrateGround',{groundTextures:ground,forestRelief:{sun:{x:0,y:1,z:0}},groundDetail:field});
 assert.equal(regional.samplers.filter(n=>n==='substrate').length,1);
 assert.match(regional.plugin.getCustomCode('fragment').CUSTOM_FRAGMENT_DEFINITIONS,/var substrate:texture_2d/);
 assert.match(regional.code,/textureSampleGrad\(substrate,/);
 // The detailed variant already saturates WebGPU's 16 texture slots.
 assert.deepEqual(detailed.samplers,tile(t,'Ground',{groundTextures:ground,forestRelief:{}}).samplers);
 assert.doesNotMatch(detailed.code,/substrateSampler/);
 assert.match(detailed.code,/arm=select\(soilSample/);
 assert.match(detailed.code,/textureSampleGrad\(field_arm,field_armSampler,patchUV/);
 field.ready=false;
 detailed.plugin.bindForSubMesh(buffer,detailed.scene);
 assert.equal(buffer.field_arm,ground.arm.value);
 publish();
 detailed.plugin.bindForSubMesh(buffer,detailed.scene);
 assert.equal(buffer.field_arm,field.value);
 for(const {code} of [regional,detailed]){
  assert.ok(code.includes('let dryGrass='));
  assert.ok(code.indexOf('let dryGrass=')<code.indexOf('dpdx(structure)'));
 }
 assert.doesNotMatch(tile(t,'Scans',{groundScans:{}}).code,/substrateReady/);
});
