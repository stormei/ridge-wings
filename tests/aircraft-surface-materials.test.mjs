import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {createAircraftSurfaceFactory,createAircraftDetailNormals} from '../src/aircraft/aircraft-surface-materials.js';

function setup(){
 const renderer={capabilities:{getMaxAnisotropy:()=>16}};
 const maps=Object.fromEntries(['aircraftGelcoatNormal','aircraftGelcoatRoughness','aircraftLs8ExteriorAo','aircraftLs8CockpitAo','aircraftLs8InteriorAo','aircraftLs8CockpitRoughness'].map(key=>[key,sample.imageMap()]));
 const context={AIRCRAFT:{name:'LS8',type:'sailplane'},renderer,environment:{},aircraftReflectionTarget:{texture:sample.imageMap()},aircraftGelcoatColor:sample.Color3.White(),...maps,...createAircraftDetailNormals(renderer)};
 const geometry=sample.panel();geometry.setAttribute('uv1',geometry.clone().getAttribute('uv'));
 return {context,geometry,...createAircraftSurfaceFactory(context)};
}
test('shared LS8 exterior keeps livery and uses gameplay AO, clearcoat and reflection maps',()=>{
 const {context,geometry,createSurface}=setup(),source=sample.surface({color:0xffffff,map:sample.imageMap()});
 const material=createSurface(source,'fuselage',geometry);
 assert.equal(material.map,source.map);assert.equal(material.normalMap,context.aircraftGelcoatNormal);
 assert.equal(material.roughnessMap,context.aircraftGelcoatRoughness);assert.equal(material.aoMap,context.aircraftLs8ExteriorAo);
 assert.equal(material.envMap,context.aircraftReflectionTarget.texture);assert.equal(material.clearcoatNormalMap,context.aircraftGelcoatNormal);
 assert.equal(material.clearcoat,.65);assert.equal(material.roughness,.3);assert.equal(material.aoMapIntensity,.84);
 assert.equal(material.side,sample.DOUBLESIDE);assert.equal(material.transparent,false);
 const shader={fragmentShader:sample.shaderHooks,vertexShader:sample.shaderHooks,uniforms:{}};
 material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/markingLuma/);
});
test('shared LS8 cockpit preserves original atlas and dedicated baked AO',()=>{
 const {context,geometry,createSurface}=setup(),source=sample.surface({name:'LS8_interior_original',map:sample.imageMap()});
 const seat=createSurface(source,'seatcushion',geometry),panel=createSurface(source,'panel1',geometry);
 assert.equal(seat.map,source.map);assert.equal(seat.aoMap,context.aircraftLs8InteriorAo);
 assert.equal(panel.aoMap,context.aircraftLs8CockpitAo);assert.equal(panel.color.toGammaSpace(true).toHexString(),'#737970');
 assert.equal(seat.userData.cockpitFinish,'original-flightgear');
});
test('shared pilot and hardware shaders compile their hooks without gameplay globals',()=>{
 const {geometry,createSurface,finishPilot}=setup();
 for(const name of ['wheel','screw','gear.lever','panel','seat','stick']){
  const material=createSurface(sample.surface(),name,geometry);
  material.onBeforeCompile({fragmentShader:sample.shaderHooks,vertexShader:sample.shaderHooks,uniforms:{}});
 }
 const pilot=sample.surface();finishPilot(pilot);
 const shader={fragmentShader:sample.shaderHooks};pilot.onBeforeCompile(shader);assert.match(shader.fragmentShader,/pilotSkin/);
});
