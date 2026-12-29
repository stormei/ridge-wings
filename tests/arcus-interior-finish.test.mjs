import {FlightMaterial} from './flight-part-fixture.mjs';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {createArcusCockpitFinish} from '../src/aircraft/arcus/arcus-s-finish.js';
import {arcusCockpitLighting} from '../src/aircraft/arcus/arcus-s-lighting.js';
import {createCanopyCues} from '../src/rendering/cockpit/canopy-cues.js';
const shader=()=>({uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader});
test('Arcus powder coat and padding preserve source normal/roughness/AO and share a filtered static detail tile',()=>{
 const finish=createArcusCockpitFinish(),normal=fixture.texture(),rough=fixture.texture(),ao=fixture.texture(),tiles=new Set(),keys=new Set();
 for(const name of ['Panel | graphite.002','Coaming | padded charcoal wrap.001']){
  const m=new FlightMaterial({surface:'coated',name,normalMap:normal,roughnessMap:rough,aoMap:ao});assert(finish.apply(m));
  assert.equal(m.normalMap,normal);assert.equal(m.roughnessMap,rough);assert.equal(m.aoMap,ao);assert.equal(m.emissive.toHexString(),'#000000');
  const s=shader();m.onBeforeCompile(s);tiles.add(s.uniforms.uAskVinyl.value);keys.add(m.customProgramCacheKey());
  assert(s.fragmentShader.includes('textureGrad'));assert(s.fragmentShader.includes('arcusSurfaceResolved'));
  assert(!s.fragmentShader.includes('askSurfaceNoise'));assert(!s.fragmentShader.includes('uniform float uTime'));
  m.dispose();
 }
 assert.equal(tiles.size,1);assert.equal(keys.size,2);let released=0;[...tiles][0].onDisposeObservable.add(()=>released++);finish.dispose();assert.equal(released,1);normal.dispose();rough.dispose();ao.dispose();
});
test('instrument lenses retain depth occlusion and one composited two-interface glass surface',()=>{
 const finish=createArcusCockpitFinish(),m=new FlightMaterial({surface:'coated',name:'Instrument cover | optical glass.001'});
 finish.apply(m);assert.equal(m.clearcoat,0);assert.equal(m.metalness,0);assert.equal(m.ior,1.52);assert(m.depthTest&&!m.depthWrite);assert(m.transparent);
 assert(m.envMapIntensity<1);const s=shader();m.onBeforeCompile(s);
 assert(s.fragmentShader.includes('reflectedLight.directSpecular+reflectedLight.indirectSpecular'));
 assert(s.fragmentShader.includes('float lensSheetF=2.*lensF/(1.+lensF)'));assert(s.fragmentShader.includes('diffuseColor.a=min(.75,lensSheetF)'));assert(s.fragmentShader.includes('*(2./(1.+lensF))/max(diffuseColor.a,.001)'));assert(!s.fragmentShader.includes('lensGrazing'));
 finish.dispose();m.dispose();
});
test('instrument hardware reuses the surface tile and keeps source knob normals and slots',()=>{
 const finish=createArcusCockpitFinish(),normal=fixture.texture(),tiles=new Set();
 for(const name of ['Panel hardware | rolled black bezel','Panel hardware | moulded knob','Panel hardware | countersunk steel']){
  const m=new FlightMaterial({surface:'coated',name,normalMap:normal});assert(finish.apply(m));assert.equal(m.normalMap,normal);
  const s=shader();m.onBeforeCompile(s);tiles.add(s.uniforms.uArcusHardwareTile.value);assert(s.fragmentShader.includes('arcusHardwareResolved'));assert(s.fragmentShader.includes('textureGrad'));assert(!s.fragmentShader.includes('uTime'));
  if(name.includes('bezel'))assert.equal(m.clearcoat,0);m.dispose();
 }
 assert.equal(tiles.size,1);finish.dispose();normal.dispose();
});
test('interior fabric, grip and shroud keep authored maps and operational artwork is untouched',()=>{
 const finish=createArcusCockpitFinish(),map=fixture.texture(),normal=fixture.texture();
 for(const name of ['Seat | charcoal blue woven | contact AO.002','Harness | slate blue webbing.001','Controls17 | moulded grip','Dashboard | matte composite shroud.001']){
  const m=new FlightMaterial({surface:'coated',name,map,normalMap:normal});assert(finish.apply(m));assert.equal(m.map,map);assert.equal(m.normalMap,normal);assert.equal(m.metalness,0);assert.equal(m.emissive.toHexString(),'#000000');m.dispose();
 }
 const sign=new FlightMaterial({surface:'coated',name:'Cockpit | operating placard atlas.001',map});assert.equal(finish.apply(sign),false);assert.equal(sign.map,map);sign.dispose();finish.dispose();map.dispose();normal.dispose();
});
test('Arcus shade lighting uses existing directional fill and does not alter exterior or other aircraft',()=>{
 const base={ambient:.1,sky:1,glass:1};assert.equal(arcusCockpitLighting(false,base),base);
 const inside=arcusCockpitLighting(true,base);assert.equal(inside.glass,base.glass);assert(inside.ambient<.26&&inside.sky>2&&inside.canopyBounce>.65);assert.deepEqual(base,{ambient:.1,sky:1,glass:1});
 const legacy=createCanopyCues({}),arcus=createCanopyCues({bodyAbsorption:.004});assert.equal(legacy.uniforms.uBodyAbsorption.value,0);assert.equal(arcus.uniforms.uBodyAbsorption.value,.004);
 assert(arcus.fragmentShader.includes('bodyAbsorption=uBodyAbsorption*uCockpitDepthTrial'));
 legacy.dispose();arcus.dispose();
});
