import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {ElectricDrive,electricAirframe} from '../aircraft/as33-me/drive.js';
import {withTowHook} from '../src/flight/aerotow-physics.js';

test('electric variant applies thrust and mast drag in JSBSim and indexes before stowing',async()=>{
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  const xml=readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
  sim.writeDataFile('aircraft/as33/as33.xml',withTowHook(electricAirframe(xml)));
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  const dt=1/120;
  sim.setDt(dt);assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  set('ic/h-sl-ft',10000);set('ic/vc-kts',58);sim.runIc();
  const drive=new ElectricDrive();
  drive.toggle();drive.adjust(1);
  for(let i=0;i<120*18;i++){
   drive.step(dt,get('velocities/vt-fps')*.3048,get('atmosphere/rho-slugs_ft3')*515.379);
   if(drive.travel<12)assert.equal(drive.thrust,0);
   set('external_reactions/me_drive/magnitude',drive.thrust/4.44822);
   set('external_reactions/me_mast/magnitude',drive.drag/4.44822);
   assert(sim.run());
  }
  assert.equal(drive.rpm,3000);assert(drive.chargeAh<18);
  const force=(drive.thrust-drive.drag)/4.44822;
  assert(force>50);assert(Math.abs(get('forces/fbx-external-lbs')-force)<1);
  assert(get('inertia/weight-lbs')>1080);
  drive.toggle();
  for(let i=0;i<120*18;i++){
   drive.step(dt,30,1.2);
   if(drive.travel<12){assert.equal(drive.rpm,0);assert(Math.abs(Math.sin(drive.phase))<1e-6);}
  }
  assert.equal(drive.travel,0);assert.equal(drive.drag,0);assert.equal(drive.thrust,0);
 }finally{sim.destroy();}
});
