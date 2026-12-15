import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {SHOWCASE_LS8_FILES,ShowcaseFlightDynamics} from '../src/showcase/showcase-flight-dynamics.js';
import {electricAirframe} from '../aircraft/as33-me/drive.js';
import {thermalBank,sharedThermalLift} from '../src/showcase/showcase-thermal.js';
import {thermalCore} from '../src/atmosphere/thermal-core.js';
test('Arcus, AS33 and Discus physics circle and gain altitude in the same coherent thermal',async()=>{
 for(const model of ['arcus','ls8','as33']){
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
 for(const name of model==='ls8'?SHOWCASE_LS8_FILES:[`${model}.xml`]){const xml=readFileSync(new URL(`../public/jsbsim-data/aircraft/${model}/${name}`,import.meta.url),'utf8');f.writeDataFile(`aircraft/${model}/${name}`,model==='as33'?electricAirframe(xml):xml);}
 f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});assert.ok(f.loadModel(model));
 const flight=new ShowcaseFlightDynamics(f,{model});flight.reset({heading:0,altitude:1800,cloudTurn:true,maxTime:90});
 flight.airmass=p=>({north:0,east:0,up:sharedThermalLift({x:0,z:0,strength:6.5,radius:330},{x:p.x+110,z:p.z})});
 flight.targetBank=s=>thermalBank(s,{x:s.x+110,z:s.z},{x:0,z:0},110);
 const result=flight.advance(70);console.log(model,result.y,result.bank,Math.hypot(result.x+110,result.z));
 assert.ok(result.y>20);assert.ok(Math.hypot(result.x+110,result.z)<350);assert.ok(Math.abs(result.heading)>2);
 }finally{f.destroy();}
 }
});
