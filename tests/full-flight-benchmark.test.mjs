import test from 'node:test';
import assert from 'node:assert/strict';
import {createFullFlightBenchmark} from '../src/rendering/full-flight-benchmark.js';

test('full flight timing rejects stopped flights and focus loss, and measures a full minute',()=>{
 const old={document:globalThis.document,navigator:globalThis.navigator};
 const elements=[];globalThis.document={hidden:false,hasFocus:()=>true,createElement:tag=>{const el={tag,style:{},append(){},remove(){}};elements.push(el);return el;},body:{append(){}}};
 let running=false,sceneryReady=true,treeCount=0;const canvas={width:1920,height:1080,dataset:{}},controller=createFullFlightBenchmark({canvas,getContext:()=>({view:'chase',running,ready:sceneryReady,cloudResolution:'.5',trees:treeCount,position:{x:0,y:200,z:0},speedKts:50,aglM:200})});
 const start=elements.find(el=>el.textContent==='Measure full-flight FPS'),output=elements.find(el=>el.tag==='output');
 start.onclick();assert.match(output.textContent,/Start free flight/);
 running=true;start.onclick();const t=performance.now();
 treeCount=800;controller.sample({now:t+15100,gap:16,cpu:5,render:0});
 controller.sample({now:t+20200,gap:16,cpu:5,render:0});assert.equal(controller.phase,'measuring');
 sceneryReady=false;controller.sample({now:t+79000,gap:16,cpu:5,render:0});assert.equal(controller.phase,'measuring');
 controller.sample({now:t+80300,gap:16,cpu:5,render:0});assert.equal(controller.phase,'complete');
 const result=JSON.parse(canvas.dataset.fullFlightBenchmark);assert.ok(result.elapsedMs>=60000);assert.equal(result.context.width,1920);assert.ok(result.flightTrack.length);assert.equal(result.render,undefined);assert.equal(result.flightValidation.airborneFraction,1);
 start.onclick();running=false;controller.sample({now:performance.now()+20,gap:16,cpu:5,render:0});assert.equal(controller.phase,'invalid');assert.match(output.textContent,/stopped or paused/);
 running=true;start.onclick();globalThis.document.hasFocus=()=>false;controller.sample({now:performance.now()+20,gap:16,cpu:5,render:0});assert.equal(controller.phase,'invalid');assert.match(output.textContent,/lost focus/);
 controller.dispose();globalThis.document=old.document;
});
