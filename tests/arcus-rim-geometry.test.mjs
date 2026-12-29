import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {FlightGeometry,FlightStream} from '../src/aircraft/flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import{reshapeArcusPaddedRim}from'../src/aircraft/arcus/arcus-rim-geometry.js';
test('rim shaping flattens crown and mounting returns, preserves topology/UVs and keeps symmetric finite normals',()=>{
 const positions=[],normals=[],uv=[];for(const[x,y]of[[0,.245],[.173,.194],[-.173,.194],[.25,-.03],[-.25,-.03],[.23,.08]])for(const z of[-.006,.006]){positions.push(x,y,1.49+z);normals.push(0,0,Math.sign(z));uv.push(x,y);}
 const source=new FlightGeometry({},null);source.setAttribute('position',new FlightStream(Float32Array.from(positions),3));source.setAttribute('normal',new FlightStream(Float32Array.from(normals),3));source.setAttribute('uv',new FlightStream(Float32Array.from(uv),2));source.index=new FlightStream(Uint16Array.from([0,1,2,3,4,5]),1);const before=[...source.attributes.position.array],g=reshapeArcusPaddedRim(source),p=g.attributes.position,n=g.attributes.normal;
 assert.deepEqual([...source.attributes.position.array],before);assert.deepEqual(g.index.array,source.index.array);assert.deepEqual(g.attributes.uv.array,source.attributes.uv.array);assert.equal(p.count,source.attributes.position.count);
 const depth=i=>p.getZ(i+1)-p.getZ(i);assert(depth(0)<.0225);assert(depth(6)<.017);assert(depth(6)<depth(10));
 assert(Math.abs(p.getX(2)+p.getX(4))<1e-7);assert(Math.abs(p.getX(6)+p.getX(8))<1e-7);
 for(let i=0;i<p.count;i++){assert([...readPoint(p,i,new Vector3()).asArray()].every(Number.isFinite));assert(Math.abs(readPoint(n,i,new Vector3()).length()-1)<1e-6);assert(Math.abs(p.getX(i)-source.attributes.position.getX(i))<.0008);assert(Math.abs(p.getY(i)-source.attributes.position.getY(i))<.0005);}
 g.dispose();source.dispose();
});
