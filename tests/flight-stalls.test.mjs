import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightStallMonitor} from '../src/flight/flight-stalls.js';
test('stall attribution uses previous RAF work and intervening asynchronous work',()=>{
 const canvas={dataset:{}};let clock=10,programs=3;
 const monitor=createFlightStallMonitor(canvas,{enabled:true,now:()=>clock,resources:()=>({programs})});
 monitor.frame({now:0,cpu:9,render:4,stages:{physics:2}});
 clock=20;monitor.measure('terrain feather',()=>{clock=110;programs=4;});
 clock=125;monitor.frame({now:120,cpu:2,render:1,stages:{physics:1}});
 const [stall]=JSON.parse(canvas.dataset.flightStalls);
 assert.equal(stall.previousCpu,9);assert.equal(stall.previousRender,4);
 assert.equal(stall.betweenFrames[0].name,'terrain feather');assert.equal(stall.betweenFrames[0].duration,90);
 assert.equal(stall.previousResources.programs,3);assert.equal(stall.resources.programs,4);
 monitor.dispose();
});
test('disabled diagnostics preserve return values and errors without touching DOM state',()=>{
 const canvas={dataset:{}},monitor=createFlightStallMonitor(canvas);
 assert.equal(monitor.measure('job',()=>42),42);
 assert.throws(()=>monitor.measure('job',()=>{throw Error('failed');}),/failed/);
 monitor.frame({now:200,cpu:3});assert.deepEqual(canvas.dataset,{});
});
