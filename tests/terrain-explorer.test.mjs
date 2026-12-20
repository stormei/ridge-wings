import test from 'node:test';
import assert from 'node:assert/strict';
import {panCamera,lookCamera,translate,zoomCamera} from '../src/ui/scenery-review/explorer-camera.js';

test('grabbing the terrain respects camera heading and height',()=>{
 const s={x:0,z:0,agl:500,heading:0};
 panCamera(s,20,100,800);
 assert.deepEqual([s.x,s.z],[-20,-100]);
 s.heading=90;s.agl=1000;
 panCamera(s,20,100,800);
 assert.deepEqual([s.x,s.z],[180,-140]);
 translate(s,0,300);
 assert.equal(s.x,480);
 assert.ok(Math.abs(s.z+140)<1e-9);
});
test('explorer limits rotation, terrain extent and wheel height',()=>{
 const s={x:0,z:0,agl:500,heading:0,pitch:0};
 lookCamera(s,-50,700);
 assert.deepEqual([s.heading,s.pitch],[350,-89]);
 lookCamera(s,100,-1000);
 assert.deepEqual([s.heading,s.pitch],[10,75]);
 translate(s,0,300000);
 assert.equal(s.z,-200000);
 for(let i=0;i<5;i++)zoomCamera(s,-500);
 assert.equal(s.agl,30);
 for(let i=0;i<6;i++)zoomCamera(s,500);
 assert.equal(s.agl,6000);
});
