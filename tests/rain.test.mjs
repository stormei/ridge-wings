import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createRain,rainVisibility} from '../src/rendering/clouds/rain.js';
test('rain is off by default, bounded, follows wind and leaves no scene resources',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),rain=createRain({scene,camera,count:100});
 rain.update({});assert.equal(rain.mesh.visible,false);
 rain.update({intensity:.5,dt:.016,windX:8,velocity:new T.Vector3(30,0,0)});
 assert.equal(rain.mesh.geometry.drawRange.count,100);assert.equal(rain.mesh.visible,true);
 const before=rain.mesh.geometry.attributes.position.array.slice();rain.update({intensity:.5,dt:0,windX:8,velocity:new T.Vector3(30,0,0)});
 assert.deepEqual(rain.mesh.geometry.attributes.position.array,before);
 camera.position.set(10000,1000,10000);rain.update({intensity:1,dt:.016});
 assert.ok(rain.mesh.geometry.attributes.position.array.every(Number.isFinite));
 assert.deepEqual(rain.mesh.position,camera.position);rain.dispose();assert.equal(scene.children.length,0);
});
test('rain visibility restores exactly when rain is disabled',()=>{
 assert.equal(rainVisibility(95,0),95);assert.ok(rainVisibility(95,1)<15);assert.equal(rainVisibility(95,-1),95);
});
