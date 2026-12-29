import {groundStyle} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {photoDetailWGSL} from '../src/rendering/babylon/bjorli-ground.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';
import {reconstructPhoto,photoReconstructionWGSL} from '../src/scenery/terrain/terrain-photo-reconstruction.js';

test('M13 reconstruction follows the Bjorli M12 and terrain switches',async()=>{
 assert.ok(reconstructPhoto(''));
 assert.ok(reconstructPhoto('?forestRealism=0&scenery13=1'));
 for(const param of ['scenery13','scenery12','terrainRealism']){
  assert.ok(!reconstructPhoto('?'+param+'=0'));
 }
 const prior=globalThis.location;
 try{
  globalThis.location={search:'?scenery13=0'};
  const control=await import('../src/scenery/terrain/terrain-photo-reconstruction.js?control');
  assert.equal(control.photoReconstructionWGSL,'');
 }finally{
  if(prior===undefined)delete globalThis.location;
  else globalThis.location=prior;
 }
});

test('the ENLB atlas keeps native texel phase across XYZ tile and re-anchor boundaries',()=>{
 const origin=fractionalTile(62.235,8.245278,18);
 const east=fractionalTile(62.235,8.245278+1/(111320*Math.cos(62.235*Math.PI/180)),18);
 const texel=1/((east.x-origin.x)*256);
 assert.ok(texel>.278&&texel<.279);
 const edge=Math.floor(origin.x);
 for(const shift of [-1,-.5,0,.5,1]){
  const x=edge+shift/256;
  const pixel=start=>(x-start)*256;
  for(const offset of [-1,0,1]){
   const a=edge-4,b=edge-2;
   assert.equal(pixel(a)+offset+a*256,pixel(b)+offset+b*256);
   assert.ok(pixel(a)+offset>12&&pixel(a)+offset<2048-12);
  }
 }
 assert.ok(photoReconstructionWGSL.includes('let nativeX=vec2f(1.,0.)/atlasSize;'));
 assert.ok(photoReconstructionWGSL.includes('let nativeY=vec2f(0.,1.)/atlasSize;'));
 assert.match(photoReconstructionWGSL,/min\(photoPixels,atlasSize-photoPixels\)/);
});

test('photo reconstruction runs only on ground, after parent blending and with no extra bindings',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const local of [true,false]){
  const tile=new PBRMaterial('ring',scene);
  Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const userData={clipMin:{},terrainBlend:{},...(local?{groundTextures:{},forestRelief:{}}:{})};
  installSurfaceEffects(tile,groundStyle({userData}),null,x=>x);
  const plugin=tile.pluginManager.getPlugin(local?'FlightTerrainGroundBlend':'FlightTerrainBlend');
  const fragment=plugin.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_LIGHTS;
  assert.equal(fragment.includes(photoReconstructionWGSL),local);
  if(!local)continue;
  assert.ok(fragment.indexOf(photoDetailWGSL)<fragment.indexOf(photoReconstructionWGSL));
  assert.match(fragment,/atlasGuard\*photoWeight\*uniforms.runwaySize.w/);
  assert.ok(fragment.indexOf('dpdy(photoPixels)')<fragment.indexOf('if(photoGate>.001)'));
  const reads=photoReconstructionWGSL.match(/textureSampleLevel\(albedoSampler,albedoSamplerSampler,/g);
  assert.equal(reads.length,4);
  assert.doesNotMatch(photoReconstructionWGSL,/uniform |discard|vertexOutputs|:sampler/);
  assert.match(fragment,/scan\*naturalSurface\*smoothstep/);
 }
});
