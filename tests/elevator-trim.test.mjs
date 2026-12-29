import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as sample from './fixtures/render-source.mjs';
import {splitTrimKnob,trimCommand,trimTravel} from '../src/flight/elevator-trim.js';

test('trim sign matches LS8 up elevator, with bounded full-stick authority',()=>{
 assert.equal(trimCommand(1),-1);assert.equal(trimCommand(-1),1);assert.equal(trimCommand(3),-1);
 // Bilinear table in the actual loaded LS8 FCS: trim contribution fades
 // to zero at either stick stop; it is not an added external pitching force.
 const fcs=fs.readFileSync('public/jsbsim-data/aircraft/ls8/Systems/ls8-fcs.xml','utf8');
 assert.match(fcs,/<independentVar lookup="column">fcs\/pitch-trim-cmd-norm/);
 const output=(stick,up)=>stick+.5*trimCommand(up)*(1-Math.abs(stick));
 assert.ok(output(-.42,1)<output(-.42,0));assert.ok(output(-.42,-1)>output(-.42,0));
 for(const up of [-1,0,1]){assert.equal(output(-1,up),-1);assert.equal(output(1,up),1);}
});
test('original GLB knob separates without moving the fixed rail',()=>{
 const b=fs.readFileSync('public/models/sailplane/ls8-flightgear.glb'),len=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+len)),bin=b.subarray(28+len);
 const node=doc.nodes.find(n=>n.name==='trim.lever'),primitive=doc.meshes[node.mesh].primitives[0];
 function attr(id){const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType],size=a.type==='VEC3'?3:1;const bytes=bin.subarray((v.byteOffset||0)+(a.byteOffset||0),(v.byteOffset||0)+(a.byteOffset||0)+a.count*size*T.BYTES_PER_ELEMENT);return new sample.FlightStream(new T(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),size);}
 const geometry=new sample.FlightGeometry({});geometry.setAttribute('position',attr(primitive.attributes.POSITION));if(primitive.indices!==undefined)geometry.index=attr(primitive.indices);
 const {moving,fixed}=splitTrimKnob(geometry),p=geometry.attributes.position;
 assert.equal(moving.index.count+fixed.index.count,geometry.index?.count??p.count);
 for(const i of moving.index.array)assert.ok(Math.abs(p.getZ(i)+.87104)<.006);
 const min=Math.min(...Array.from(moving.index.array,i=>p.getZ(i))),max=Math.max(...Array.from(moving.index.array,i=>p.getZ(i)));
 assert.ok(min-trimTravel>=-.96251);assert.ok(max+trimTravel<=-.77956);
 assert.ok(fixed.index.count>0);
});
