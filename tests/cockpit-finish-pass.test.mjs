import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {analogInstrumentFinish,cockpitFinishKind,createCockpitFinishPass} from '../src/rendering/cockpit/cockpit-finish-pass.js';
test('ASK21 uses LS8-quality printed gauge finishes while preserving original textures',()=>{
 const map=new THREE.Texture(),model=new THREE.Group();
 const dial=new THREE.Mesh(new THREE.CircleGeometry(),new THREE.MeshStandardMaterial({map}));
 dial.name='ASK21_NATIVE_front_asi_backplane';dial.userData.ask21Native=true;model.add(dial);
 assert.equal(analogInstrumentFinish('ASK21_NATIVE_front_asi_glass'),null);
 assert.equal(cockpitFinishKind('ASK21_NATIVE_front_panel_panelF1'),'panel');
 const original=dial.material,pass=createCockpitFinishPass(model,{});pass.setEnabled(true);
 assert.equal(dial.material.map,map);assert.equal(dial.material.emissiveMap,map);
 assert.equal(dial.material.roughness,.82);assert.equal(dial.material.emissiveIntensity,.085);
 pass.dispose();assert.equal(dial.material,original);
});
test('analog finishes preserve artwork and leave electronic displays alone',()=>{
 for(const name of ['FGI_S3_face','FGI_RADIO_base','FGI_ASI_glass'])assert.equal(analogInstrumentFinish(name),null);
 const model=new THREE.Group(),map=new THREE.Texture();
 const source=new THREE.MeshPhysicalMaterial({map,emissiveMap:map,emissiveIntensity:.21,clearcoat:.72});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),source);mesh.name='FGI_ASI_asiface';model.add(mesh);
 const pass=createCockpitFinishPass(model,{});pass.setEnabled(true);
 assert.equal(mesh.material.map,map);assert.equal(mesh.material.emissiveIntensity,.085);assert.equal(mesh.material.roughness,.82);assert.equal(mesh.material.clearcoat,0);
 pass.setEnabled(false);assert.equal(mesh.material,source);assert.equal(source.emissiveIntensity,.21);assert.equal(source.clearcoat,.72);pass.dispose();
});
test('finishes exclude exterior, glazing and instruments',()=>{
 for(const n of ['wing','canopy.frame','FGI_ASI_asiface','canopywindowint','panel1','placards.interior'])assert.equal(cockpitFinishKind(n),null);
 assert.equal(cockpitFinishKind('canopy.frame.int'),'frame');assert.equal(cockpitFinishKind('seatcushion'),'fabric');
});
test('black knobs retain their artwork and gain a non-emissive charcoal finish',()=>{
 const model=new THREE.Group(),map=new THREE.Texture(),source=new THREE.MeshPhysicalMaterial({map,clearcoat:.72});
 for(const name of ['FGI_S3_s3mainknob','FGI_S3_s3body']){const mesh=new THREE.Mesh(new THREE.BoxGeometry(),source);mesh.name=name;model.add(mesh);}
 const pass=createCockpitFinishPass(model,{});pass.setEnabled(true);
 for(const mesh of model.children){
  assert.equal(mesh.material.map,map);assert.equal(mesh.material.emissive.getHex(),0);
  const shader={fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>'};mesh.material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('vec3(.03,.029,.027)'));
 }
 pass.dispose();for(const mesh of model.children)assert.equal(mesh.material,source);
});
test('comparison restores original materials and glass exactly',()=>{
 const model=new THREE.Group(),source=new THREE.MeshPhongMaterial(),mesh=new THREE.Mesh(new THREE.PlaneGeometry(),source);mesh.name='seatcushion';model.add(mesh);
 const glass=new THREE.MeshPhysicalMaterial({opacity:.082,roughness:.075,envMapIntensity:1.08});
 const pass=createCockpitFinishPass(model,{glass:[glass]});pass.setEnabled(true);assert.notEqual(mesh.material,source);assert.equal(mesh.material.roughness,.96);
 pass.setEnabled(false);assert.equal(mesh.material,source);assert.equal(glass.opacity,.082);assert.equal(glass.roughness,.075);pass.dispose();
});
test('frame gains a satin highlight while keeping the dark seal matte',()=>{
 const model=new THREE.Group(),source=new THREE.MeshStandardMaterial();
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),source);mesh.name='canopyframeint';model.add(mesh);
 const pass=createCockpitFinishPass(model,{});pass.setEnabled(true);
 assert.equal(mesh.material.roughness,.48);assert.equal(mesh.material.envMapIntensity,.28);
 const shader={fragmentShader:'#include <roughnessmap_fragment>'};mesh.material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('mix(roughnessFactor,.94,seal)'));
 pass.dispose();assert.equal(mesh.material,source);
});
test('instrument reflections reuse environment and toggle without replacing gauge artwork',()=>{
 const glass=new THREE.MeshPhysicalMaterial({opacity:.082,roughness:.075,envMapIntensity:1.08});
 const originalHook=glass.onBeforeCompile,originalKey=glass.customProgramCacheKey;
 const pass=createCockpitFinishPass(new THREE.Group(),{glass:[glass]});
 const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};glass.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('dot(normal,normalize(vViewPosition))'));
 pass.setEnabled(true);assert.equal(shader.uniforms.uInstrumentReflection.value,1);
 assert.equal(glass.opacity,.082);assert.equal(glass.envMapIntensity,1.08*2.2);
 pass.setEnabled(false);assert.equal(shader.uniforms.uInstrumentReflection.value,0);assert.equal(glass.envMapIntensity,1.08);
 pass.dispose();assert.equal(glass.onBeforeCompile,originalHook);assert.equal(glass.customProgramCacheKey,originalKey);
});
