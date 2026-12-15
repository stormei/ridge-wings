import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {syncPhysicsGround,physicsSceneAltitude} from '../src/scenery/terrain/terrain-physics.js';
import {WaterBallast} from '../src/flight/water-ballast.js';

test('runtime terrain is MSL, while scene altitude can be below departure',()=>{
 const values=new Map([['position/h-sl-ft',200/.3048]]),fdm={setPropertyValue:(k,v)=>values.set(k,v),getPropertyValue:k=>values.get(k)};
 assert.ok(syncPhysicsGround(fdm,20));assert.equal(values.get('position/terrain-elevation-asl-ft'),20/.3048);
 assert.equal(physicsSceneAltitude(fdm,583),-383);
 assert.equal(syncPhysicsGround(fdm,null),false);assert.equal(syncPhysicsGround(fdm,NaN),false);
 assert.equal(values.get('position/terrain-elevation-asl-ft'),20/.3048);
});

test('real LS8 JSBSim continues flying below the old 583 m invisible floor',async()=>{
 const fdm=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  for(const file of ['ls8.xml','Systems/ls8-ground_reactions.xml','Systems/ls8-fcs.xml','Systems/ls8-aerodynamics.xml','Systems/ls8-external_reactions.xml'])fdm.writeDataFile(`aircraft/ls8/${file}`,fs.readFileSync(`public/jsbsim-data/aircraft/ls8/${file}`,'utf8'));
  fdm.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});fdm.setDt(1/120);assert.ok(fdm.loadModel('ls8'));
  const set=(k,v)=>fdm.setPropertyValue(k,v),get=k=>fdm.getPropertyValue(k);
  for(const name of ['/glider/canopy-jettison-cmd','/sim/systems/wingflexer/z-m','/controls/electric/battery-selector-switch','/sim/hitches/hook-open'])set(name,0);
  for(const [k,v] of Object.entries({'ic/h-sl-ft':650/.3048,'ic/terrain-elevation-ft':583/.3048,'ic/vt-kts':60,'ic/gamma-deg':-12,'ic/alpha-deg':3.4,'ic/lat-gc-deg':62.5,'ic/long-gc-deg':7.75,'gear/gear-cmd-norm':0,'/glider/canopy-cmd':0,'/ls8/options/wingtips':0}))set(k,v);
  fdm.runIc();let crossed=false;
  const dryWeight=get('inertia/weight-lbs'),ballast=new WaterBallast();ballast.load(100,5);ballast.step(0,set);fdm.run();
  assert.ok(Math.abs((get('inertia/weight-lbs')-dryWeight)/2.20462262185-105)<.01,'tank loading must change JSBSim mass');
  ballast.open=true;ballast.step(60,set);fdm.run();
  assert.ok(Math.abs((get('inertia/weight-lbs')-dryWeight)/2.20462262185-42)<.01,'dumping must reduce JSBSim mass');
  ballast.load(0,0);ballast.step(0,set);
  for(let i=0;i<120*30;i++){
   syncPhysicsGround(fdm,20);set('fcs/elevator-cmd-norm',.2);fdm.run();
   const altitude=get('position/h-sl-ft')*.3048;
   assert.ok(Number.isFinite(altitude));
   if(altitude<560){crossed=true;assert.ok(physicsSceneAltitude(fdm,583)<-23);assert.ok(get('position/h-agl-ft')*.3048>400);assert.ok(get('velocities/vc-kts')>30);break;}
  }
  assert.ok(crossed,'aircraft must descend through former Bjorli floor');
  assert.ok(Math.abs(get('position/terrain-elevation-asl-ft')*.3048-20)<.01);
 }finally{fdm.destroy();}
});
