import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {sceneryProjection,sceneryShadowWGSL} from '../src/rendering/babylon/scenery-shadows.js';

test('contact bias reads the direction toward the sun from the snapped reverse-depth map',()=>{
 const span=Number(sceneryShadowWGSL.match(/sceneryNear\[2\]\.z\)\*(\d+)\./)[1]);
 for(const ray of [new Vector3(0,-1,0),new Vector3(-2,-.1,1),new Vector3(3,-4,-7)]){
  const expected=ray.normalizeToNew().negate();
  for(const eye of [Vector3.Zero(),new Vector3(1937,560,-400)]){
   const m=sceneryProjection(eye,ray,176).m;
   const toLight=new Vector3(m[2],m[6],m[10]).scale(span);
   assert.ok(Vector3.Distance(toLight,expected)<1e-6);
  }
 }
 assert.match(sceneryShadowWGSL,/groundWeight\*smoothstep\(\.15,\.62,dot\(n,toLight\)\)/);
 assert.match(sceneryShadowWGSL,/q.z\+mix\(\.11,\.035,contact\)/);
});

test('contact response tightens both sides of a filtered edge and keeps half coverage',()=>{
 const strength=Number(sceneryShadowWGSL.match(/smoothstep\(0\.,1\.,coverage\),(\.\d+)\*contact/)[1]);
 const edge=x=>x+strength*(x*x*(3-2*x)-x);
 assert.ok(edge(.25)<.25);
 assert.equal(edge(.5),.5);
 for(let i=1;i<=256;i++){
  const x=i/256;
  assert.ok(edge(x)>edge(x-1/256));
  assert.ok(Math.abs(edge(x)+edge(1-x)-1)<1e-12);
 }
});
