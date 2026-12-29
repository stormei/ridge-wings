import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightGeometry,FlightStream} from '../src/aircraft/flight-geometry.js';
import {creasedNormals} from '../src/aircraft/creased-normals.js';

test('flight normals split sharp edges and retain packed attributes, groups and morphs',()=>{
 const p=new FlightStream(new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]),3);
 const color=new FlightStream(new Uint8Array([0,1,23,255]),1,true);
 const original=new FlightGeometry({position:p,color},new FlightStream(new Uint16Array([0,1,2,1,0,3]),1));
 original.groups.push({start:3,count:3,materialIndex:1});
 original.morphAttributes.position=[p];
 const split=creasedNormals(original,Math.PI/4);
 assert.deepEqual(split.groups,original.groups);
 assert.equal(split.index,null);
 assert.deepEqual(split.attributes.color.array,new Uint8Array([0,1,23,1,0,255]));
 assert.ok(split.attributes.color.normalized);
 assert.deepEqual(split.morphAttributes.position[0].array,split.attributes.position.array);
 assert.equal(split.attributes.normal.getZ(0),1);
 assert.equal(split.attributes.normal.getY(4),1);
 assert.equal(original.attributes.position.count,4);
 const smooth=creasedNormals(split,Math.PI*.75);
 for(const i of [0,1,3,4]){
  assert.ok(Math.abs(smooth.attributes.normal.getY(i)-Math.SQRT1_2)<1e-6);
  assert.ok(Math.abs(smooth.attributes.normal.getZ(i)-Math.SQRT1_2)<1e-6);
 }
});
