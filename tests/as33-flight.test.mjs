import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';

test('AS 33 Es 18 m reproduces the manual 400 kg polar and drives all eight flap detents',async()=>{
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8'));
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(1/120);assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  set('ic/h-sl-ft',300);set('ic/terrain-elevation-ft',0);set('ic/lat-gc-deg',62);set('ic/long-gc-deg',8);set('ic/vc-kts',58);set('ic/alpha-deg',4);set('ic/gamma-deg',-1);set('gear/gear-cmd-norm',0);set('gear/gear-pos-norm',0);sim.runIc();
  const launch=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:58});assert(launch.converged,JSON.stringify(launch));
  for(const [index,target] of [-6,-3,-1,1,3,7,12,48].entries()){
   set('fcs/flap-cmd-norm',(index-4)/(index<4?4:3));
   sim.run();assert(Math.abs(get('fcs/flap-pos-deg')-target)<.001);
  }
  for(let i=0;i<720;i++)sim.run();
  for(const [speed,cmd,sink] of [[100,1/3,.50],[140,-.5,.81],[180,-1,1.42]]){
   set('ic/h-sl-ft',300);set('fcs/flap-cmd-norm',cmd);
   const trim=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:speed/1.852});assert(trim.converged,JSON.stringify(trim));
   for(let i=0;i<120*25;i++)assert(sim.run());
   const actual=get('velocities/v-down-fps')*.3048;
   assert(Math.abs(actual-sink)<.06,`${speed} km/h: ${actual} m/s`);
   assert(Math.abs(get('velocities/vc-kts')*1.852-speed)<1);
   const compensated=get('aero/force/as33-drag')*get('velocities/vt-fps')*.3048/get('inertia/weight-lbs')-actual;
   assert(Math.abs(compensated)<.025);
  }
 }finally{sim.destroy();}
});
