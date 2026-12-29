import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightMaterial} from '../src/aircraft/gltf-materials.js';
import {createOriginalLs8Interior} from '../src/aircraft/flightgear-interior.js';
test('structural cockpit finishes reuse atlas and supplied normal texture',()=>{
 const map={},normal={};
 const source=new FlightMaterial({name:'LS8_interior_test',map});
 for(const name of ['panel.2','canopyframeint','nose.int','interior']){
  const m=createOriginalLs8Interior(source,name,{compositeNormal:normal});
  assert.equal(m.surface,'pbr');assert.equal(m.map,map);assert.equal(m.normalMap,normal);assert.ok(m.roughness>=.7);assert.equal(m.metalness,0);
 }
 assert.equal(source.map,map);
});
test('instrument artwork stays on original material path',()=>{
 const source=new FlightMaterial({name:'LS8_placards_test',map:{}});
 const m=createOriginalLs8Interior(source,'instrumentFace');
 assert.equal(m.surface,'phong');assert.equal(m.map,source.map);
});
