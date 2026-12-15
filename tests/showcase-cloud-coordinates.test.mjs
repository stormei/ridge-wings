import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stabilizeCloudCoordinates} from '../src/showcase/showcase-cloud-coordinates.js';
test('precision patch matches installed Takram mapping and fails loudly on drift',()=>{
 const source=readFileSync(new URL('../node_modules/@takram/three-clouds/src/shaders/clouds.glsl',import.meta.url),'utf8');
 assert.match(stabilizeCloudCoordinates(source),/m.x \* sqrt\(6.0/);
 assert.throws(()=>stabilizeCloudCoordinates('changed upstream shader'));
});
test('rationalized coordinate is equivalent and continuous at face centre',()=>{
 for(const x of [-.5,-.01,-.0001,0,.0001,.01,.5]){
  const y=.002,a=1.5+x*x-y*y,q=-2*x*x+2*y*y-3;
  const stable=x*Math.sqrt(6/(a+.5*Math.sqrt(q*q-24*x*x)));
  const original=Math.sign(x)*Math.sqrt(Math.max(0,a-.5*Math.sqrt(q*q-24*x*x)));
  assert.ok(Number.isFinite(stable));assert.ok(Math.abs(stable-original)<1e-8);
  assert.equal(Math.sign(stable),Math.sign(x));
 }
});
test('float32 face-centre coordinate retains small displacements',()=>{
 const f=Math.fround,x=f(.0001),xx=f(x*x),a=f(1.5+xx),q=f(-3-2*xx);
 const root=f(Math.sqrt(f(f(q*q)-f(24*xx))));
 const old=Math.sqrt(f(a-f(.5*root)));
 const stable=f(x*f(Math.sqrt(f(6/f(a+f(.5*root))))));
 assert.equal(old,0,'old mapping collapses small positions into a stripe');
 assert.ok(stable>.0001&&Number.isFinite(stable));
});
