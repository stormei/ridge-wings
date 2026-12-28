import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightCues} from '../src/flight/flight-cues.js';
import {createPilotHeadMotion} from '../src/flight/pilot-head.js';
import {mixRumble} from '../src/flight/gamepad-feedback.js';
import {createHardwareProfile,airflowProfile} from '../src/audio/airflow-audio.js';
import {loadImmersion,presets} from '../src/ui/immersion.js';

const dt=1/120;
function rig(){
 const cues=createFlightCues(),head=createPilotHeadMotion(),hardware=createHardwareProfile();
 const immersion={...presets.Realistic,breathing:0};
 return {cues,step(input){
  const feedback=cues.step(dt,input);
  const audio={feedback,immersion,airspeedKts:50};
  return {eye:{...head.update(dt,feedback,immersion)},motors:mixRumble(feedback,immersion.ground,{},true),
   hardware:{...hardware.update(audio,dt)},sound:airflowProfile(audio)};
 }};
}

test('one fixed-step cable release drives the seat, hook and both grips, with no reset pulse',()=>{
 const {cues,step}=rig();
 for(let i=0;i<120;i++)step({towAttached:true,tensionN:1600});
 const result=step({});
 assert.ok(result.hardware.strike>.4&&result.motors.strong>.1&&result.motors.weak>.08);
 assert.ok(result.eye.fore<0);
 const next=step({});
 assert.ok(next.eye.fore>result.eye.fore);
 assert.equal(next.hardware.strike,0);
 step({towAttached:true,tensionN:1500});
 cues.reset();
 assert.equal(step({}).motors.strong,0);
});

test('gust, steady lift, stall, recovery and contact share a single state',()=>{
 const {step}=rig();
 const smooth=step({qbarPsf:10});
 assert.equal(smooth.motors.weak,0);
 const gust=step({qbarPsf:10,nz:1.5,airBump:.8});
 assert.ok(gust.eye.heave<0&&gust.hardware.creak>0&&gust.sound.pressure>smooth.sound.pressure&&gust.motors.weak>.2);
 let settled;
 for(let i=0;i<600;i++)settled=step({qbarPsf:10,nz:1.5});
 assert.ok(settled.motors.strong<.001&&settled.eye.heave<-.003);
 let stall;
 for(let i=0;i<60;i++)stall=step({qbarPsf:6,nz:1.5,alphaDeg:16});
 assert.ok(stall.sound.buffet>.05&&stall.motors.weak>.33);
 let recovery;
 for(let i=0;i<60;i++)recovery=step({qbarPsf:6,nz:1.5,alphaDeg:4});
 assert.ok(recovery.motors.weak>0&&recovery.motors.weak<stall.motors.weak);
 for(let i=0;i<600;i++)step({verticalMps:-1.2,nz:1});
 const touchdown=step({ground:true,gearLoad:3,groundMps:20});
 assert.ok(touchdown.hardware.rolling>.08&&touchdown.motors.strong>.35&&touchdown.eye.heave<0);
});

test('settings survive valid zeroes and ignore malformed storage',()=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try{
  let data='invalid';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>data}});
  assert.deepEqual(loadImmersion(),presets.Realistic);
  data='{"turnLook":2,"controller":0,"head":"off","extra":5}';
  assert.deepEqual(loadImmersion(),{...presets.Realistic,turnLook:1,controller:0});
 }finally{
  if(old)Object.defineProperty(globalThis,'localStorage',old);
  else delete globalThis.localStorage;
 }
});
