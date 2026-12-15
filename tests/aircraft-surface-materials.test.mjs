import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createAircraftSurfaceFactory,createAircraftDetailNormals} from '../src/aircraft/aircraft-surface-materials.js';

function setup(){
 const renderer={capabilities:{getMaxAnisotropy:()=>16}};
 const maps=Object.fromEntries(['aircraftGelcoatNormal','aircraftGelcoatRoughness','aircraftLs8ExteriorAo','aircraftLs8CockpitAo','aircraftLs8InteriorAo','aircraftLs8CockpitRoughness'].map(key=>[key,new THREE.Texture()]));
 const context={AIRCRAFT:{name:'LS8',type:'sailplane'},renderer,environment:{},aircraftReflectionTarget:{texture:new THREE.Texture()},aircraftGelcoatColor:new THREE.Color(0xffffff),...maps,...createAircraftDetailNormals(renderer)};
 const geometry=new THREE.PlaneGeometry();geometry.setAttribute('uv1',geometry.getAttribute('uv').clone());
 return {context,geometry,...createAircraftSurfaceFactory(context)};
}
test('shared LS8 exterior keeps livery and uses gameplay AO, clearcoat and reflection maps',()=>{
 const {context,geometry,createSurface}=setup(),source=new THREE.MeshStandardMaterial({color:0xffffff,map:new THREE.Texture()});
 const material=createSurface(source,'fuselage',geometry);
 assert.equal(material.map,source.map);assert.equal(material.normalMap,context.aircraftGelcoatNormal);
 assert.equal(material.roughnessMap,context.aircraftGelcoatRoughness);assert.equal(material.aoMap,context.aircraftLs8ExteriorAo);
 assert.equal(material.envMap,context.aircraftReflectionTarget.texture);assert.equal(material.clearcoatNormalMap,context.aircraftGelcoatNormal);
 assert.equal(material.clearcoat,.65);assert.equal(material.roughness,.3);assert.equal(material.aoMapIntensity,.84);
 assert.equal(material.side,THREE.DoubleSide);assert.equal(material.transparent,false);
 const shader={fragmentShader:THREE.ShaderLib.physical.fragmentShader,vertexShader:THREE.ShaderLib.physical.vertexShader,uniforms:{}};
 material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/markingLuma/);
});
test('shared LS8 cockpit preserves original atlas and dedicated baked AO',()=>{
 const {context,geometry,createSurface}=setup(),source=new THREE.MeshStandardMaterial({name:'LS8_interior_original',map:new THREE.Texture()});
 const seat=createSurface(source,'seatcushion',geometry),panel=createSurface(source,'panel1',geometry);
 assert.equal(seat.map,source.map);assert.equal(seat.aoMap,context.aircraftLs8InteriorAo);
 assert.equal(panel.aoMap,context.aircraftLs8CockpitAo);assert.equal(panel.color.getHex(),0x737970);
 assert.equal(seat.userData.cockpitFinish,'original-flightgear');
});
test('shared pilot and hardware shaders compile their hooks without gameplay globals',()=>{
 const {geometry,createSurface,finishPilot}=setup();
 for(const name of ['wheel','screw','gear.lever','panel','seat','stick']){
  const material=createSurface(new THREE.MeshStandardMaterial(),name,geometry);
  material.onBeforeCompile({fragmentShader:THREE.ShaderLib.physical.fragmentShader,vertexShader:THREE.ShaderLib.physical.vertexShader,uniforms:{}});
 }
 const pilot=new THREE.MeshStandardMaterial();finishPilot(pilot);
 const shader={fragmentShader:THREE.ShaderLib.physical.fragmentShader};pilot.onBeforeCompile(shader);assert.match(shader.fragmentShader,/pilotSkin/);
});
