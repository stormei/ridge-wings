import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {depthHistory} from '../src/rendering/babylon/scenery-depth.js';

function setup(){
 const prepare=depthHistory(),data=new Float32Array(44);
 const projection=Matrix.FromValues(1,0,0,0,0,2,0,0,0,0,.000001,-1,0,0,.1,0);
 const camera={position:new Vector3(),projection,view:Matrix.Identity()};
 const depth={width:1279,height:799,_hardwareTexture:{view:{}}};
 const target={renderPassId:2,samples:1,activeCamera:camera,depthStencilTexture:depth};
 const step=(frame,revision=1)=>prepare(target,camera.view.multiply(projection),frame,revision,data);
 return {step,target,data,camera,depth};
}
test('previous clip includes prior jitter and motion widens the test rectangle',()=>{
 const {step,camera,data}=setup();
 assert.equal(step(1),false);
 assert.equal(step(2),true);
 assert.deepEqual([...data.slice(40,43)],[1279,799,3]);
 const prior=[...camera.projection.m];
 camera.projection.m[8]=.001;camera.projection.markAsUpdated();
 camera.position.x=1;
 assert.equal(step(3),true);
 assert.deepEqual([...data.slice(24,40)],prior);
 assert.ok(data[42]>3&&data[43]>0&&data[43]<.001);
});
test('history resets for gaps, target changes, uploads, cuts and incompatible projections',()=>{
 const {step,target,camera,depth}=setup();
 step(1);
 assert.equal(step(3),false);
 assert.equal(step(4,2),false);
 assert.equal(step(5),false);
 target.renderPassId++;
 assert.equal(step(6),false);
 depth._hardwareTexture.view={};
 assert.equal(step(7),false);
 camera.position.y=20;
 assert.equal(step(8),false);
 camera.view=Matrix.RotationY(.3);
 assert.equal(step(9),false);
 assert.equal(step(10),true);
 target.samples=4;
 assert.equal(step(11),false);
 target.samples=1;
 assert.equal(step(12),false);
 camera.projection=Matrix.Identity();
 assert.equal(step(13),false);
 assert.equal(step(14),false);
 target.depthStencilTexture=null;
 assert.equal(step(15),false);
});
test('direct presentation targets cannot reuse offscreen depth orientation',()=>{
 const {step,target}=setup();
 step(1);
 assert.equal(step(2),true);
 target.renderTarget={_disableEngineYFlip:true};
 assert.equal(step(3),false);
 assert.equal(step(4),false);
 target.renderTarget._disableEngineYFlip=false;
 assert.equal(step(5),false);
 assert.equal(step(6),true);
});
