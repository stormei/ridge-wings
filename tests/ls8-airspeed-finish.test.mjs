import test from 'node:test';
import assert from 'node:assert/strict';
import {testScene,FlightPart,streams,FlightMaterial,AircraftMap,CreateDiscVertexData} from './flight-part-fixture.mjs';
import {refineLs8Airspeed} from '../src/aircraft/ls8/ls8-airspeed-finish.js';
test('ASI refinement leaves needle, calibration artwork and source resources intact',t=>{
 const scene=testScene(t);
 const model=new FlightPart(scene,'Root'),geometry=streams(CreateDiscVertexData({radius:.04,tessellation:36})),map=new AircraftMap({width:1,height:1});
 const material=new FlightMaterial({map}),base=new FlightPart(scene,'Mesh',geometry,material);
 base.name='FGI_ASI_asibase';model.attach(base);
 const needle=new FlightPart(scene,'Needle');needle.name='FGI_ASI_asineedle';needle.node.rotation.z=.9;model.attach(needle);
 const dispose=refineLs8Airspeed(model,8);
 assert.equal(needle.node.rotation.z,.9);assert.equal(needle.parent,model);
 assert.equal(base.material.map.image,map.image);assert.notEqual(base.material.map,map);
 assert.ok(base.getObjectByName('LS8_ASI_SmoothBezel'));assert.equal(refineLs8Airspeed(model),null);
 dispose();assert.equal(base.geometry,geometry);assert.equal(base.material,material);assert.equal(base.children.length,0);
});
test('other models are not modified',t=>assert.equal(refineLs8Airspeed(new FlightPart(testScene(t),'Root')),null));
