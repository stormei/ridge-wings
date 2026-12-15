import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {SHOWCASE_LS8_FILES,ShowcaseFlightDynamics} from '../src/showcase/showcase-flight-dynamics.js';
test('Arcus showcase integrates its gameplay model with thermal wind',async()=>{
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
 f.writeDataFile('aircraft/arcus/arcus.xml',readFileSync(new URL('../public/jsbsim-data/aircraft/arcus/arcus.xml',import.meta.url),'utf8'));
 f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});assert.ok(f.loadModel('arcus'));
 const flight=new ShowcaseFlightDynamics(f,{model:'arcus'});flight.reset({heading:1,altitude:2600,cloudTurn:true,maxTime:90});
 flight.airmass=()=>({north:0,east:2,up:2});
 const samples=[];for(let t=.1;t<60;t+=.1){const s=flight.advance(t);assert.ok(Object.values(s).every(Number.isFinite));samples.push(s);}
 console.log('Arcus final',samples.at(-1));
 assert.ok(samples.every(s=>s.speed>20&&s.speed<55&&Math.abs(s.bank)<.8&&Math.abs(s.pitch)<.5));
 assert.ok(Math.hypot(samples.at(-1).x,samples.at(-1).z)>500);
 const lifted=samples.at(-1).y;flight.reset({heading:1,altitude:2600,cloudTurn:true,maxTime:90});flight.airmass=()=>({north:0,east:2,up:0});
 const calm=flight.advance(59.9);assert.ok(lifted-calm.y>60,'thermal wind produces an aerodynamic climb rather than moving the mesh');
 // A calm summit pass should settle again after the preceding fjord dive.
 flight.reset({heading:1,altitude:1800,cloudTurn:true,maxTime:100});
 flight.targetBank=()=>0;
 flight.airmass=()=>({north:.6,east:1.2,up:1});
 flight.advance(45);
 flight.targetPitch=-.2;
 const dive=flight.advance(53);
 assert.ok(dive.pitch<0);
 flight.targetPitch=null;
 const recovered=[];
 for(let t=75;t<=95;t+=.25)recovered.push(flight.advance(t).pitch);
 assert.ok(Math.max(...recovered)-Math.min(...recovered)<Math.PI/180,'settled pitch spans less than one degree');
 assert.ok(Math.abs(flight.get('velocities/vc-kts')-flight.speed)<2);
 }finally{f.destroy();}
});
