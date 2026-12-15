import {buildArcusFdm} from '../scripts/build-arcus-fdm.mjs';
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
async function setup({cgShiftM=0}={}){const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});f.writeDataFile('aircraft/arcus/arcus.xml',buildArcusFdm({cgMm:170+cgShiftM*1000}));f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});f.setDt(1/120);assert(f.loadModel('arcus'));const set=(k,v)=>f.setPropertyValue(k,v),get=k=>f.getPropertyValue(k);for(const[k,v]of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vc-kts':58,'ic/alpha-deg':4.5,'ic/gamma-deg':-1.6,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'gear/gear-cmd-norm':1}))set(k,v);f.runIc();const trim=solveArcusTrim({set,get,runIc:()=>f.runIc()});assert(trim.converged);const run=t=>{for(let i=0;i<t*120;i++){assert(f.run());assert(Number.isFinite(get('position/h-sl-ft')));}};return {f,set,get,run,trim};}
test('Arcus dedicated experimental FDM: stable 120-second glide, trim, controls, flaps, gear and drag response',async()=>{
 const {f,set,get,run}=await setup();try{run(120);assert(Math.abs(get('velocities/vc-kts')-58)<.1);assert(Math.abs(get('attitude/phi-rad'))<.01);assert(Math.abs(get('aero/alpha-deg')-4.73)<.1);assert(Math.abs(get('inertia/weight-lbs')/2.20462262185-610)<.01);
 const q0=get('velocities/q-rad_sec');set('fcs/elevator-cmd-norm',-.4);run(.3);assert(get('velocities/q-rad_sec')>q0+.01,'Aft elevator pitches up');set('fcs/aileron-cmd-norm',.5);set('fcs/rudder-cmd-norm',.4);run(.3);assert(get('velocities/p-rad_sec')>.01);assert(get('fcs/rudder-pos-norm')>.39);
 set('fcs/flap-cmd-norm',-1);run(.1);assert.equal(get('fcs/flap-pos-deg'),-12);set('fcs/flap-cmd-norm',1);run(.1);assert.equal(get('fcs/flap-pos-deg'),12);
 set('gear/gear-cmd-norm',0);run(5.1);assert(get('gear/gear-pos-norm')<.001);set('gear/gear-cmd-norm',1);run(5.1);assert(get('gear/gear-pos-norm')>.999);
 const before=get('aero/force/arcus-drag');set('fcs/speedbrake-cmd-norm',1);run(.7);assert(get('fcs/speedbrake-pos-norm')>.999);assert(get('aero/force/arcus-drag')>before*1.5);
 }finally{f.destroy();}
});
test('Arcus simple collision proxies support the aircraft on the ground with gear down and stowed',async()=>{
 for(const gear of [1,0]){const {f,set,get,run}=await setup();try{
  for(const[k,v]of Object.entries({'ic/h-sl-ft':4,'ic/terrain-elevation-ft':0,'ic/vt-kts':0,'ic/vc-kts':0,'ic/theta-deg':5,'ic/alpha-deg':0,'ic/gamma-deg':0,'gear/gear-cmd-norm':gear,'fcs/elevator-cmd-norm':0}))set(k,v);
  f.runIc();run(30);assert(get('position/h-sl-ft')>.3,'No terrain fall-through');assert(get('position/h-sl-ft')<4);assert(Math.abs(get('velocities/v-down-fps'))<.1,'Contact settles');assert(get('gear/wow')>.5);assert(get('gear/unit[0]/WOW')>.5||gear===0);
 }finally{f.destroy();}}
});
test('Arcus separated airflow and sideslip dissipate energy',async()=>{
 const {f,set,get}=await setup();try{
 const dragCoefficient=(alpha,beta)=>{
  set('ic/alpha-deg',alpha);set('ic/beta-deg',beta);
  for(let i=0;i<20;i++)f.runIc();
  return get('aero/force/arcus-drag')/(get('aero/qbar-psf')*get('metrics/Sw-sqft'));
 };
 const clean=dragCoefficient(4,0),right=dragCoefficient(4,10),left=dragCoefficient(4,-10);
 assert(right>clean+.015,'Slipping increases drag');
 assert(Math.abs(right-left)<1e-6,'Slip drag is symmetric');
 assert(dragCoefficient(30,0)>clean+.4,'Deep stall cannot retain clean-glide drag');
 assert(dragCoefficient(-30,0)>clean+.4,'Negative separated flow also dissipates energy');
 }finally{f.destroy();}
});
test('Arcus published polar: free glides at reference mass remain within 0.08 m/s',async()=>{
 for(const [kph,flap,target] of [[100,4,.6097],[130,0,.7199],[170,-8,1.2116]]){
  const {f,set,get,run}=await setup();try{
   set('inertia/pointmass-weight-lbs[1]',174*2.20462262185);
   set('gear/gear-cmd-norm',0);run(6);
   set('ic/h-sl-ft',1000);set('fcs/flap-cmd-norm',flap/12);
   const trim=solveArcusTrim({set,get,runIc:()=>f.runIc(),speedKts:kph/1.852});assert(trim.converged);
   run(30);assert(Math.abs(get('inertia/weight-lbs')/2.20462262185-704)<.01);
   assert(Math.abs(get('velocities/vc-kts')*1.852-kph)<.2);
   assert(Math.abs(get('velocities/v-down-fps')*.3048-target)<.08,`${kph} km/h sink`);
  }finally{f.destroy();}
 }
});
test('Arcus full-control turn reversal matches manual within 15 percent',async()=>{
 const {f,set,get,run}=await setup();try{
 set('inertia/pointmass-weight-lbs[1]',70*2.20462262185);
 set('fcs/flap-cmd-norm',1);set('gear/gear-cmd-norm',0);run(6);
 for(const [k,v] of Object.entries({'ic/vc-kts':98/1.852,'ic/phi-deg':-45,'ic/alpha-deg':6,'ic/theta-deg':5}))set(k,v);
 f.runIc();set('fcs/aileron-cmd-norm',1);let elapsed=0;
 while(get('attitude/phi-deg')<45&&elapsed<10){
  // Test pilot coordination only; no controller is added to the aircraft.
  set('fcs/rudder-cmd-norm',Math.max(-1,Math.min(1,-get('aero/beta-deg')*.12)));
  assert(f.run());elapsed+=1/120;
 }
 assert(Math.abs(elapsed-4.8)<.72,`Reversal took ${elapsed}s`);
 }finally{f.destroy();}
});
test('Arcus stall lift and aileron softening vary with flap configuration',async()=>{
 const {f,set,get}=await setup();try{
 const sample=(alpha,flap)=>{set('ic/alpha-deg',alpha);set('fcs/flap-cmd-norm',flap);for(let i=0;i<20;i++)f.runIc();return get('aero/arcus-cl');};
 for(const [flap,ias] of [[-1,93],[0,86],[2/3,82]]){
  const peak=sample(14,flap),speed=Math.sqrt(2*750*9.80665/(1.225*15.59*peak))*3.6;
  assert(Math.abs(speed-ias)<1.5,`Forward-CG IAS target approximated as CAS: ${flap} ${peak} ${speed}`);
  assert(sample(18,flap)<peak*.8,'Lift breaks after peak');
 }
 set('fcs/aileron-cmd-norm',.5);sample(8,0);const attached=get('aero/moment/arcus-roll')/get('aero/qbar-psf');sample(18,0);
 assert(Math.abs(get('aero/moment/arcus-roll')/get('aero/qbar-psf'))<Math.abs(attached)*.4);
 }finally{f.destroy();}
});

test('Arcus physical CG displacement changes longitudinal stability without a synthetic CG controller',async()=>{
 const slopes=[];
 for(const cgShiftM of [-.12,0,.12]){
  const {f,set,get}=await setup({cgShiftM});try{
   const sample=alpha=>{set('ic/alpha-deg',alpha);for(let i=0;i<20;i++)f.runIc();return get('accelerations/qdot-rad_sec2');};
   slopes.push((sample(6)-sample(4))/2);
  }finally{f.destroy();}
 }
 assert(slopes.every(Number.isFinite));
 assert(slopes[0]<slopes[1]&&slopes[1]<slopes[2],`Aft CG reduces restoring pitch response: ${slopes}`);
});
test('Arcus pitch and yaw control impulses produce finite signed responses',async()=>{
 for(const direction of [-1,1]){
  const {f,set,get,run,trim}=await setup();try{
   set('fcs/elevator-cmd-norm',trim.elevator+direction*.1);run(.25);
   assert(direction*get('velocities/q-rad_sec')<0,'Elevator moment has correct sign');
   set('fcs/elevator-cmd-norm',trim.elevator);set('fcs/rudder-cmd-norm',direction*.2);run(.25);
   assert(direction*get('velocities/r-rad_sec')<0,'Rudder moment has correct sign');
   assert(Number.isFinite(get('aero/beta-rad')));
  }finally{f.destroy();}
 }
});

test('Arcus CG sweep: trim, static stability, pitch/yaw impulses and free recovery',async()=>{
 const results=[];
 for(let cgMm=50;cgMm<=290;cgMm+=30){
  for(const [speedKts,flap] of [[45,2/3],[58,0],[90,-2/3]]){
   const {f,set,get,run}=await setup({cgShiftM:(cgMm-170)/1000});try{
    set('fcs/flap-cmd-norm',flap);
    const trim=solveArcusTrim({set,get,runIc:()=>f.runIc(),speedKts});assert(trim.converged,`Trim CG ${cgMm}, ${speedKts}kt: ${JSON.stringify(trim)}`);
    const evaluate=alpha=>{set('ic/alpha-deg',alpha);for(let i=0;i<20;i++)f.runIc();return get('accelerations/qdot-rad_sec2');};
    const slope=(evaluate(trim.alphaDeg+.1)-evaluate(trim.alphaDeg-.1))/.2;
    assert(slope<0,`Restoring pitch moment at CG ${cgMm}, ${speedKts}kt: ${slope}`);
    set('ic/alpha-deg',trim.alphaDeg);for(let i=0;i<20;i++)f.runIc();run(30);
    assert(Math.abs(get('velocities/vc-kts')-speedKts)<.25,'Unassisted trim remains steady');
    set('fcs/elevator-cmd-norm',trim.elevator-.05);run(.25);
    assert(get('velocities/q-rad_sec')>0,'Aft stick pitches up');
    set('fcs/elevator-cmd-norm',trim.elevator);run(15);
    assert(Math.abs(get('velocities/q-rad_sec'))<.03,'Pitch rate settles after release');
    set('fcs/rudder-cmd-norm',.15);run(.25);assert(get('velocities/r-rad_sec')<0,'Rudder responds');
    set('fcs/rudder-cmd-norm',0);run(15);
    assert(Math.abs(get('aero/beta-deg'))<3,'Sideslip settles after rudder release');
    assert(Math.abs(get('velocities/r-rad_sec'))<.03,'Yaw rate remains bounded');
    results.push({cgMm,speedKts,flap,trimElevator:trim.elevator,staticPitchSlope:slope,
     finalSpeedKts:get('velocities/vc-kts'),finalBetaDeg:get('aero/beta-deg')});
   }finally{f.destroy();}
  }
 }
 fs.mkdirSync(new URL('../reports/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('../reports/arcus-cg-handling.json',import.meta.url),JSON.stringify({estimated:true,referenceMassKg:610,cases:results},null,2)+'\n');
});
test('Arcus generated model matches default configuration and rejects CG outside envelope',()=>{
 assert.equal(fs.readFileSync(new URL('../public/jsbsim-data/aircraft/arcus/arcus.xml',import.meta.url),'utf8'),buildArcusFdm());
 for(const cgMm of [49,291,NaN,Infinity])assert.throws(()=>buildArcusFdm({cgMm}),RangeError);
});
