import {FlightMaterial} from './flight-part-fixture.mjs';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {finishArcusExterior,refineArcusExteriorCanopy} from '../src/aircraft/arcus/arcus-exterior-finish.js';
import {createExteriorCanopyMaterial} from '../src/aircraft/aircraft-exterior.js';
test('gelcoat retains authored maps, normals and livery alpha with bounded physical polish',()=>{
 const map=fixture.texture(),normal=fixture.texture(),rough=fixture.texture();
 for(const name of ['Arcus | polished white gelcoat.001','Arcus | safety red.001','LIVERY | HB2526 vermilion orange.001','LOD0 decal | LIVERY_FUSELAGE_REG_L']){
  const m=new FlightMaterial({surface:'coated',name,map,normalMap:normal,roughnessMap:rough,transparent:name.startsWith('LOD'),alphaTest:.4});const alpha=m.transparent;
  assert(finishArcusExterior(m));assert.equal(m.map,map);assert.equal(m.normalMap,normal);assert.equal(m.roughnessMap,rough);assert.equal(m.transparent,alpha);assert.equal(m.alphaTest,.4);assert.equal(m.metalness,0);assert.equal(m.envMapIntensity,1,'printed livery shares the paint reflection exposure');assert(m.clearcoat>0&&m.clearcoat<1);assert(m.normalScale.x<=.1);
  const s={fragmentShader:fixture.fragmentShader};m.onBeforeCompile(s);assert(s.fragmentShader.includes('roughnessFactor=clamp'));assert(s.fragmentShader.includes('.31,.43'),'base remains broader than the independent coating');assert(m.clearcoatRoughness<.15);assert(!s.fragmentShader.includes('gl_FragCoord'));assert(!s.fragmentShader.includes('#define receiveShadow false'),'self-shadow diagnostic must never remain enabled');
  if(name.startsWith('Arcus')||name.startsWith('LIVERY')){assert(s.fragmentShader.includes('irradiance*=.35'));assert(s.fragmentShader.includes('iblIrradiance*=1.15'));assert(!s.fragmentShader.includes('reflectedLight.indirectDiffuse*=.72'));assert(s.fragmentShader.includes('#include <aomap_fragment>'));assert(s.fragmentShader.includes('#include <lights_fragment_end>'));}
  m.dispose();
 }
 const panel=new FlightMaterial({surface:'coated',name:'Panel | graphite.002'});assert.equal(finishArcusExterior(panel),false);panel.dispose();map.dispose();normal.dispose();rough.dispose();
});
test('Arcus canopy retains thin-sheet depth/transmission, morph path and surface-anchored wear',()=>{
 const env=fixture.texture(),color=fixture.texture(),depth=fixture.texture(),size=new Vector2(100,100);
 const m=refineArcusExteriorCanopy(createExteriorCanopyMaterial(env,{color,depth,size}));
 assert.equal(m.envMap,env);assert.equal(m.depthWrite,false);assert.equal(m.metalness,0);assert.equal(m.ior,1.49);assert.equal(m.blending,0);
 assert(m.envMapIntensity<=1&&m.envMapIntensity>.85);assert(m.roughness>=.05&&m.roughness<.09);
 const s={uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader};m.onBeforeCompile(s);
 assert(s.vertexShader.includes('#include <morphtarget_vertex>'));assert(s.vertexShader.includes('canopyEdgeDistance'));assert(s.fragmentShader.includes('opaqueDepth'));assert(s.fragmentShader.includes('sheetF'));assert(s.fragmentShader.includes('polishingMark(vArcusGlassUv'));assert(!s.fragmentShader.includes('uTime'));assert.equal(s.uniforms.uExteriorScene.value,color);m.dispose();env.dispose();color.dispose();depth.dispose();
});
