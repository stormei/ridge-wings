import {FlightPart,FlightMaterial,streams} from './flight-part-fixture.mjs';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import {as33RevealSurface} from '../src/showcase/showcase-as33.js';
import {createArcusModelReveal} from '../src/aircraft/arcus/arcus-model-reveal.js';

test('the reveal follows the live wing and restores the aircraft and glass layers on replay or exit',()=>{
 const aircraft=new FlightPart(fixture.world,'Group'),model=new FlightPart(fixture.world,'Group');
 aircraft.attach(model);
 const wing=new FlightPart(fixture.world,'Mesh',streams(CreateBoxVertexData({width:20,height:.1,depth:1})),new FlightMaterial());
 wing.name='WING_L';wing.layers.mask=1<<1;model.attach(wing);
 const glass=new FlightPart(fixture.world,'Mesh',wing.geometry,new FlightMaterial({surface:'coated'}));
 glass.userData.arcusAuthoredGlass=true;glass.layers.mask=1<<2;model.attach(glass);
 const reveal=createArcusModelReveal(aircraft,model);
 for(const exit of [null,16]){
  reveal.update(1);
  assert.equal(wing.layers.mask,0);
  assert.equal(glass.layers.mask,0);
  const [clay,wire]=wing.children;
  assert.equal(wire.geometry,wing.geometry);
  assert.equal(wire.material.wireframe,true);
  assert.equal(wire.visible,true);
  assert.equal(clay.visible,false);
  reveal.update(10);
  assert.equal(clay.visible,true);
  assert.equal(clay.material.flatShading,true);
  assert.equal(wire.visible,false);
  reveal.update(14.5);
  assert.equal(wing.layers.mask,2);
  assert.equal(glass.layers.mask,4);
  assert.equal(clay.material.opacity,.5);
  reveal.update(exit);
  assert.equal(wing.children.length,0);
 }
 reveal.update(1);reveal.dispose();
 assert.equal(wing.layers.mask,2);assert.equal(glass.layers.mask,4);
 assert.equal(glass.children.length,0);
});


test('AS33 uses the same topology, clay and finished-airframe reveal as the Arcus',()=>{
 const aircraft=new FlightPart(fixture.world,'Group'),model=new FlightPart(fixture.world,'Group');aircraft.attach(model);
 const wing=new FlightPart(fixture.world,'Mesh',streams(CreateBoxVertexData({width:18,height:.1,depth:1})),new FlightMaterial());
 wing.name='Port_Inner_panel_•_AS_33';wing.layers.mask=1<<1;model.attach(wing);
 const glass=new FlightPart(fixture.world,'Mesh',wing.geometry,new FlightMaterial({surface:'coated'}));glass.userData.as33Glass=true;glass.layers.mask=1<<2;model.attach(glass);
 const reveal=createArcusModelReveal(aircraft,model,{surface:as33RevealSurface});
 reveal.update(2);assert.equal(wing.layers.mask,0);assert.equal(glass.layers.mask,0);
 const [clay,wire]=wing.children;assert.equal(wire.material.wireframe,true);assert.equal(wire.visible,true);
 reveal.update(10);assert.equal(clay.visible,true);assert.equal(wire.visible,false);
 reveal.update(17);assert.equal(wing.children.length,0);assert.equal(wing.layers.mask,2);assert.equal(glass.layers.mask,4);
 reveal.update(1);reveal.dispose();assert.equal(wing.children.length,0);assert.equal(wing.layers.mask,2);
 wing.geometry.dispose();wing.material.dispose();glass.material.dispose();
});
