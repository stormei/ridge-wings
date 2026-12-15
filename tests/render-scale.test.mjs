import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderScaleController} from '../src/rendering/render-scale.js';
function run(controller,fps,scale,from,to){for(let now=from;now<=to;now+=1000)scale=controller.update({fps,scale,min:.85,max:1.5,now});return scale}
test('short frame dips do not resize, sustained overload does',()=>{
 const c=createRenderScaleController();assert.equal(run(c,40,1,0,2000),1);assert.equal(run(c,40,1,3000,4000),.9);
});
test('fast windows need twenty seconds of headroom before increasing quality',()=>{
 const c=createRenderScaleController();assert.equal(run(c,60,1,0,19000),1);assert.equal(run(c,60,1,20000,20000),1.05);
});
test('failed upscale is not retried repeatedly',()=>{
 const c=createRenderScaleController();let s=run(c,60,1,0,20000);s=run(c,40,s,21000,30000);assert.equal(s,.95);s=run(c,60,s,31000,90000);assert.equal(s,.95);
});
test('critical overload reacts faster and obeys the quality floor',()=>{
 const c=createRenderScaleController();assert.equal(run(c,20,.9,0,2000),.85);assert.equal(run(c,20,.85,3000,20000),.85);
});
test('moderate frame rate stays stable and external mode changes reset measurements',()=>{
 const c=createRenderScaleController();assert.equal(run(c,54,1,0,60000),1);assert.equal(c.update({fps:40,scale:1.25,min:1.25,max:1.5,now:61000}),1.25);
});
test('flight can target near-60 cadence while cloud resolution retains its original target',()=>{
 const flight=createRenderScaleController(),cloud=createRenderScaleController();
 let a=1.25,b=1.25;
 for(let now=0;now<=10000;now+=1000){
  a=flight.update({fps:52,scale:a,min:1,max:1.5,now,targetFps:56});
  b=cloud.update({fps:52,scale:b,min:1,max:1.5,now});
 }
 assert.equal(a,1.15);assert.equal(b,1.25);
});
