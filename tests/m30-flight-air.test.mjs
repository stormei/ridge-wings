import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {createVariometer} from '../src/flight/variometer.js';
import {createAirBumps} from '../src/flight/air-bumps.js';
import {airflowProfile} from '../src/audio/airflow-audio.js';
import {createCockpitHeadMotion} from '../src/rendering/cockpit/cockpit-head-motion.js';
import {createFlightCues} from '../src/flight/flight-cues.js';
import {mixRumble} from '../src/flight/gamepad-feedback.js';
import {createThermalWingLift,thermalWingLiftSlopes,thermalRollProperty,withAs33WingAir} from '../src/flight/thermal-wing-lift.js';
import {advanceThermalSite,cloudSlice} from '../src/atmosphere/thermal-parcels.js';

const dt=1/120;
test('TE audio leads the electronic needle, suppresses impulses and preserves true sink',()=>{
 const v=createVariometer();
 v.reset({altitudeM:1200,tasMps:30,verticalMps:-.7});
 let audioTime,needleTime;
 for(let i=1;i<=1200;i++){
  const a=v.update({altitudeM:1200+2*i*dt,tasMps:30,dt});
  if(a.audio>.18)audioTime??=i*dt;
  if(a.electronic>.18)needleTime??=i*dt;
 }
 console.log({audioTime,needleTime});
 assert.ok(audioTime<needleTime&&audioTime>.15);
 assert.ok(Math.abs(v.read().audio-2)<.001);
 v.reset({altitudeM:1200,tasMps:30,verticalMps:-.7});
 assert.equal(v.read().audio,-.7);
 assert.ok(v.update({altitudeM:1210,tasMps:30,dt}).audio<0);
 v.reset({altitudeM:1200,tasMps:30});
 for(let i=1;i<=240;i++){
  const tasMps=30-i*dt;
  const a=v.update({altitudeM:1200+(900-tasMps**2)/19.6133,tasMps,dt});
  assert.ok(Math.abs(a.audio)<1e-8);
 }
});

test('a changing gust reaches both feedback channels and a steady field settles',()=>{
 const b=createAirBumps(),air={agl:300,turbulence:.2};
 b.step(dt,air);
 assert.equal(b.level,0);
 for(let i=0;i<12;i++)b.step(dt,{...air,turbulence:-.2});
 const airBump=b.level;
 assert.ok(airBump>.7&&airBump<=1);
 const fly={ground:false,speedKts:57,airspeedKts:57,nz:1,airbrake:0,rpm:0};
 assert.ok(airflowProfile({...fly,airBump}).pressure>airflowProfile(fly).pressure);
 assert.equal(airflowProfile({...fly,airBump,active:false}).master,0);
 const cues=createFlightCues();
 assert.ok(mixRumble(cues.step(dt,{...fly,qbarPsf:12,airBump})).weak>0);
 for(let i=0;i<900;i++)b.step(dt,{...air,turbulence:-.2});
 assert.ok(b.level<.001);
 b.step(dt,{...air,agl:0});
 assert.equal(b.level,0);
});

const origin={x:0,y:400,z:0};
const level={heading:0,bank:0,pitch:0,span:18,airspeed:30};
function coefficient(sample,attitude=level){
 const w=createThermalWingLift(sample,thermalWingLiftSlopes.as33,{as33:true});
 w.sample(origin,attitude);
 for(let i=0;i<120;i++)w.step(dt);
 return w.coefficient;
}
test('only differential air rolls the wing, with heading, ground and stall guards',()=>{
 assert.equal(coefficient(()=>3),0);
 assert.ok(coefficient(p=>p.x)<0);
 assert.ok(coefficient(p=>p.z,{...level,heading:Math.PI/2})<0);
 assert.ok(coefficient(p=>p.x,{...level,heading:Math.PI})>0);
 assert.equal(coefficient(p=>p.x,{...level,grounded:true}),0);
 assert.equal(coefficient(p=>p.x,{...level,alpha:15}),0);
 assert.ok(Math.abs(coefficient(p=>100*p.x))<.004);
});

test('JSBSim AS 33 lifts the wing in stronger rising air',async()=>{
 const xml=readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
 async function run(sign){
  const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
  try{
   sim.writeDataFile('aircraft/as33/as33.xml',withAs33WingAir(xml));
   sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
   sim.setDt(dt);assert(sim.loadModel('as33'));
   sim.setPropertyValue('ic/h-sl-ft',10000);sim.setPropertyValue('ic/vc-kts',58);sim.runIc();
   sim.setPropertyValue(thermalRollProperty,coefficient(p=>sign*p.x*.03));
   for(let i=0;i<30;i++)assert(sim.run());
   return sim.getPropertyValue('velocities/p-rad_sec');
  }finally{sim.destroy();}
 }
 const right=await run(1),left=await run(-1);
 console.log({right,left});
 assert.ok(right<0&&left>0);
});

test('cloud footprint and depth interpolate between solver steps, then dissipate',()=>{
 const params={target:1,ground:0,base:1000,top:1800,wind:()=>({x:5,z:0})};
 const s=advanceThermalSite(null,900,params);
 const mature=cloudSlice(s,910,1000);
 assert.ok(mature.cloudTop>1320&&mature.cloudTop<=1800);
 s.parcels=[];s.heat=s.charge=0;
 advanceThermalSite(s,910,{...params,target:0});
 const begin=cloudSlice(s,910,1000),middle=cloudSlice(s,915,1000),end=cloudSlice(s,920,1000);
 assert.deepEqual(begin,mature);
 assert.ok(Math.abs(middle.x-begin.x-25)<1e-6);
 assert.ok(end.amount<middle.amount&&middle.amount<begin.amount);
 assert.ok(end.cloudTop<middle.cloudTop&&middle.cloudTop<begin.cloudTop);
 advanceThermalSite(s,1810,{...params,target:0});
 assert.equal(cloudSlice(s,1810,1000),null);
});

test('turbulence adds bounded cockpit lag only with measured load changes',()=>{
 const calm=createCockpitHeadMotion(),rough=createCockpitHeadMotion(),c=createFlightCues();
 c.step(dt,{});
 for(let i=0;i<30;i++){
  const input={nz:1.45,airBump:.8,qbarPsf:12};
  calm.update(dt,input);
  rough.update(dt,c.step(dt,input));
 }
 assert.ok(rough.state.heave<calm.state.heave&&rough.state.heave>=-.020);
 for(let i=0;i<600;i++)rough.update(dt,c.step(dt,{nz:1,airBump:.8,qbarPsf:12}));
 assert.ok(Math.abs(rough.state.heave)<1e-7);
});

test('measured JSBSim gear reaction produces a stronger impact on a steeper descent',async()=>{
 async function land(gamma){
   const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
   try{
    sim.writeDataFile('aircraft/as33/as33.xml',readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8'));
    sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
    sim.setDt(dt);assert(sim.loadModel('as33'));
    const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
    set('ic/h-sl-ft',2.6);set('ic/terrain-elevation-ft',0);set('ic/lat-gc-deg',62);set('ic/long-gc-deg',8);set('ic/vc-kts',50);set('ic/alpha-deg',6);set('ic/gamma-deg',gamma);set('gear/gear-cmd-norm',1);set('gear/gear-pos-norm',1);sim.runIc();
    const model=createFlightCues();
    let force=0,impact=0,contact=0;
    for(let i=0;i<120;i++){
     assert(sim.run());
     const ground=get('gear/wow')>.5,gearLoad=-get('forces/fbz-gear-lbs')/get('inertia/weight-lbs');
     if(ground)contact++;
     const s=model.step(dt,{ground,gearLoad,verticalMps:get('velocities/h-dot-fps')*.3048});
     force=Math.max(force,gearLoad);impact=Math.max(impact,s.impact);
    }
    assert.ok(contact>0);return {force,impact};
   }finally{sim.destroy();}
  }
 const shallow=await land(-1),steep=await land(-4);
 assert.ok(shallow.force>0&&steep.force>shallow.force);
 assert.ok(shallow.impact>0&&steep.impact>shallow.impact&&steep.impact<=1);
});

test('quiet air stays below the motor gate and compression stands out from rollout',()=>{
 const model=createFlightCues();
 const quiet=mixRumble(model.step(dt,{qbarPsf:12,airBump:.02}));
 assert.ok(quiet.strong<.012&&quiet.weak<.012);
 const gust=mixRumble(model.step(dt,{qbarPsf:12,airBump:.25,verticalMps:-1}));
 assert.ok(gust.weak>gust.strong&&gust.weak>.1);
 const ground={ground:true,groundMps:22,gearLoad:1.2};
 const hit=mixRumble(model.step(dt,ground));
 for(let i=0;i<100;i++)model.step(dt,ground);
 assert.ok(hit.strong>3*mixRumble(model.state).strong);
});

test('short gusts change sound colour and pressure while a sustained bank settles',()=>{
 const steady=airflowProfile({airspeedKts:58});
 const rough=airflowProfile({airspeedKts:58,airBump:.28});
 assert.ok(rough.pressure>steady.pressure*1.5);
 assert.ok(rough.bodyFrequency>steady.bodyFrequency&&rough.cutoff>steady.cutoff);
 assert.equal(airflowProfile({airspeedKts:58,loadFactor:1.6,loadRumble:0}).buffet,0);
 assert.ok(airflowProfile({airspeedKts:58,loadRumble:.4}).buffet>0);
 assert.equal(airflowProfile({airspeedKts:0,airBump:1}).pressure,0);
});

test('head pitch follows signed load transients and returns to rest',()=>{
 const model=createFlightCues(),eye=createCockpitHeadMotion();
 model.step(dt,{});
 for(let i=0;i<20;i++)eye.update(dt,model.step(dt,{nz:1.35,airBump:.5,qbarPsf:12}));
 assert.ok(eye.state.pitch<0&&eye.state.heave<0);
 for(let i=0;i<500;i++)eye.update(dt,model.step(dt,{nz:1.35,airBump:.5,qbarPsf:12}));
 assert.ok(Math.abs(eye.state.pitch)<1e-6);
});
