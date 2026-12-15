import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeVegetation,vegetationCandidates,VEGETATION_AIRPORTS,vegetationKey} from '../src/scenery/vegetation/vegetation-studio-data.js';
test('all twelve locations have distinct saves',()=>{assert.equal(Object.keys(VEGETATION_AIRPORTS).length,12);assert.notEqual(vegetationKey('molde'),vegetationKey('bjorli'));});
test('placements are deterministic and bounded',()=>{const d=normalizeVegetation({areas:[{radius:1000,density:250,seed:3}]});const a=vegetationCandidates(d);assert.equal(a.length,2500);assert.deepEqual(a,vegetationCandidates(d));assert.ok(a.every(t=>Math.hypot(t.x,t.z)<=1000));});
test('exclusions remove all overlapping candidates and settings sanitize',()=>{const d=normalizeVegetation({areas:[{radius:100},{type:'exclude',radius:150}]});assert.equal(vegetationCandidates(d).length,0);assert.equal(normalizeVegetation({areas:[{height:999}]}).areas[0].height,30);assert.equal(normalizeVegetation().enabled,false);});
test('brush overlap does not duplicate trees and erasers survive save roundtrip',()=>{
 const stamp={x:0,z:0,radius:100};
 const one=normalizeVegetation({areas:[{type:'pine',stamps:[stamp]}]});
 const repeated=normalizeVegetation({areas:[{type:'pine',stamps:[stamp,stamp]}]});
 assert.deepEqual(vegetationCandidates(one),vegetationCandidates(repeated));
 assert.ok(vegetationCandidates(one).every(t=>t.species==='pine'));
 one.areas[0].erasers=[{x:0,z:0,radius:100}];
 assert.equal(vegetationCandidates(normalizeVegetation(JSON.parse(JSON.stringify(one)))).length,0);
});
