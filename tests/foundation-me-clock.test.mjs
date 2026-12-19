import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {ElectricDrive,electricAirframe} from '../aircraft/as33-me/drive.js';
import {withTowHook} from '../src/flight/aerotow-physics.js';
import {createFlightClock,flightStepSeconds as dt} from '../src/simulation/flight-clock.js';
import {syncPhysicsGround} from '../src/scenery/terrain/terrain-physics.js';

const xml=readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
const model=withTowHook(electricAirframe(xml));

async function fly(fps){
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',model);
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(dt);
  assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  set('ic/h-sl-ft',10000);
  set('ic/vc-kts',58);
  sim.runIc();
  const drive=new ElectricDrive(),clock=createFlightClock();
  drive.toggle();
  drive.adjust(1);
  let ticks=0;
  for(let frame=0;frame<18*fps;frame++){
   const steps=clock.advance(1/fps,1);
   for(let tick=0;tick<steps;tick++){
    drive.step(dt,get('velocities/vt-fps')*.3048,get('atmosphere/rho-slugs_ft3')*515.379);
    set('external_reactions/me_drive/magnitude',drive.thrust/4.44822);
    set('external_reactions/me_mast/magnitude',drive.drag/4.44822);
    syncPhysicsGround(sim,583);
    assert(sim.run());
    ticks++;
   }
  }
  return {ticks,altitudeFt:get('position/h-sl-ft'),speedFps:get('velocities/vt-fps'),
   groundM:get('position/terrain-elevation-asl-ft')*.3048,rpm:drive.rpm,chargeAh:drive.chargeAh};
 }finally{sim.destroy();}
}

test('AS 33 Me reproduces 18 seconds of powered JSBSim flight across frame rates',async()=>{
 const reference=await fly(120);
 assert.equal(reference.ticks,2160);
 assert.equal(reference.rpm,3000);
 assert(reference.chargeAh<18);
 assert(Math.abs(reference.groundM-583)<1e-6);
 assert(Number.isFinite(reference.altitudeFt)&&reference.speedFps>0);
 for(const fps of [10,24,59,144])assert.deepEqual(await fly(fps),reference,`at ${fps} FPS`);
});
