import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanopyField} from '../src/scenery/vegetation/canopy-field.js';

function setup(){
 const data=new Uint8Array(128*128*4),field=createCanopyField({image:{width:128,data}});
 const eye={x:128,y:0,z:128};
 const tile={data:new Float32Array([2,0,2,16,6,.4,0,1,0,0,.5,.1, 22,0,2,16,6,.4,0,1,0,0,.5,.8]),altitude:0};
 function step(now,near,settings){
  for(let n=0;n<8;n++)field.update(now,eye,near,(x,z)=>x===0&&z===0?tile:null,1,settings);
 }
 return {step,eye,field,alpha:x=>data[4*(64*128+64+x)+3]};
}

test('canopy tracks tree growth and thinning without rebuilding for small adaptive changes',()=>{
 const {step,eye,field,alpha}=setup();
 step(0,true,{density:.5,height:.5});
 assert.equal(alpha(0),64);
 assert.equal(alpha(5),0);
 step(800,true,{density:.51,height:.5});
 assert.equal(field.updates,1);
 step(1600,true,{density:1});
 assert.equal(alpha(5),128);
 eye.y=1000;
 step(2400,true,{density:1,halfDensity:1000});
 assert.equal(alpha(5),0);
 assert.equal(alpha(0),128);
});

test('new plans retain the last width and wait for a complete scan even on cache hits',()=>{
 const {step,field}=setup();
 step(0,true,{revision:1});
 step(800,undefined,{revision:0});
 assert.equal(field.updates,1);
 step(810,true,{revision:2});
 assert.equal(field.pending,true);
 step(1600,true,{revision:2});
 assert.equal(field.pending,false);
 assert.equal(field.updates,1);
 step(2400,false,{revision:3});
 assert.equal(field.updates,2);
 assert.equal(field.scale,1/1024);
 step(2500,false,{revision:4,density:0});
 assert.equal(field.pending,false);
 assert.equal(field.power,0);
});
