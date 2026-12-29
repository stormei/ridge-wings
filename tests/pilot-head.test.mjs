import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {createCockpitHeadMotion} from '../src/rendering/cockpit/cockpit-head-motion.js';
import {createFlightCues} from '../src/flight/flight-cues.js';
import {createPilotHeadMotion} from '../src/flight/pilot-head.js';

const dt=1/120,settings={head:1,stabilization:1,vibration:1,ground:1,turnLook:0,breathing:0};
function run(eye,cues,count=120,options=settings){
 for(let i=0;i<count;i++)eye.update(dt,cues,options);
 return eye.state;
}
const still=eye=>Object.values(eye.state).every(v=>v===0);

test('legacy callers retain their six-axis spring response',()=>{
 const eye=createPilotHeadMotion(),spring=createCockpitHeadMotion();
 const cues=Object.freeze({nx:.2,ny:-.3,nz:1.3,headLoad:-.12,p:.3,q:.25,r:-.1});
 for(let i=0;i<80;i++)assert.deepEqual(eye.update(dt,cues),spring.update(dt,cues));
});

test('rightward acceleration and yaw give left lag in the AS 33 camera basis',()=>{
 const left=new Vector3(1,0,0).applyRotationQuaternionInPlace(sample.Quaternion.RotationYawPitchRoll(Math.PI,0,0));
 const h=run(createPilotHeadMotion(),{nx:.3,ny:.2,nz:1.4,r:.2});
 assert.ok(h.sway*left.x<0&&h.yaw*left.x<0&&h.fore<0&&h.heave<0);
});

test('stabilization counters angular impulses and washes out during steady turns',()=>{
 const eye=createPilotHeadMotion(),passive=createPilotHeadMotion();
 const rates={p:.2,q:.1,r:.15},off={...settings,stabilization:0};
 const a=run(eye,rates,8),b=run(passive,rates,8,off);
 assert.ok(a.roll<b.roll&&a.pitch<b.pitch&&a.yaw>b.yaw);
 run(eye,rates,600);run(passive,rates,600,off);
 for(const key in a)assert.ok(Math.abs(a[key]-b[key])<1e-9);
});

test('optional turn look follows the horizon and yields to manual view',()=>{
 for(const sign of [-1,1]){
  const eye=createPilotHeadMotion(),opt={...settings,head:0,turnLook:1};
  const cues={r:sign*.2,bankRad:sign*Math.PI/4};
  const h=run(eye,cues,480,opt);
  assert.ok(-sign*h.yaw>.07&&Math.abs(h.pitch-Math.abs(h.yaw))<1e-6);
  run(eye,{...cues,manualLook:true},60,opt);
  assert.ok(Math.abs(h.yaw)<.001&&h.pitch<.001);
  eye.reset();
  run(eye,{...cues,ny:.3},480,opt);
  assert.ok(still(eye));
 }
});

test('breathing is optional, repeatable, below half a millimetre and fades in rough air',()=>{
 const eye=createPilotHeadMotion(),opt={...settings,breathing:1};
 run(eye,{},600);assert.ok(still(eye));
 eye.reset();
 const first={...run(eye,{},120,opt)};
 assert.ok(first.heave>.0002&&first.heave<.0005);
 run(eye,{roughAir:1},480,opt);assert.ok(Math.abs(eye.state.heave)<1e-6);
 eye.reset();assert.deepEqual(run(eye,{},120,opt),first);
});

test('shared thermal load gives signed heave on entry and exit',()=>{
 const eye=createPilotHeadMotion(),model=createFlightCues();
 function load(nz){
  for(let i=0;i<60;i++)eye.update(dt,model.step(dt,{nz,qbarPsf:18,airBump:.7}),settings);
  return eye.state.heave;
 }
 assert.equal(load(1),0);assert.ok(load(1.35)<-.003);assert.ok(load(.7)>.003);
});

test('airbrake and stall texture require airflow, settle on recovery and respect vibration gain',()=>{
 for(const input of [{airbrake:1},{alphaDeg:16}]){
  const model=createFlightCues(),eye=createPilotHeadMotion(),muted=createPilotHeadMotion();
  const off={...settings,vibration:0};
  function segment(data){
   let peak=0;
   for(let i=0;i<360;i++){
    const cues=model.step(dt,data);
    peak=Math.max(peak,Math.abs(eye.update(dt,cues,settings).heave));
    assert.equal(muted.update(dt,cues,off).heave,0);
   }
   return peak;
  }
  assert.equal(segment(input),0);
  const peak=segment({...input,qbarPsf:18});
  assert.ok(peak>.0001&&peak<.002);
  segment({qbarPsf:18});
  assert.ok(Math.abs(eye.state.heave)<.00001);
 }
});

test('shared ground texture follows speed and surface and can be disabled independently',()=>{
 function motion(groundMps,roughness,options=settings){
  const eye=createPilotHeadMotion(),model=createFlightCues();
  let energy=0;
  for(let i=0;i<600;i++){
   const h=eye.update(dt,model.step(dt,{ground:true,groundMps,roughness}),options);
   if(i>=240)energy+=h.heave**2;
  }
  return energy;
 }
 assert.equal(motion(0,.78),0);
 assert.ok(motion(18,.78)>motion(18,.35));
 assert.ok(motion(18,.35)>motion(8,.35));
 assert.equal(motion(18,.78,{...settings,ground:0}),0);
 assert.equal(motion(18,.78,{...settings,vibration:0}),0);
});

test('tow release unloads the seat, touchdown compresses it, and both decay',()=>{
 const eye=createPilotHeadMotion();
 assert.ok(run(eye,{tow:.7}).fore<0);
 assert.ok(run(eye,{towRelease:.7},8).fore>0);
 assert.ok(run(eye,{impact:.7},8).heave<-.001);
 assert.ok(Object.values(run(eye,{},240)).every(v=>Math.abs(v)<1e-8));
});

test('pause freezes all channels and extreme telemetry respects limits',()=>{
 const eye=createPilotHeadMotion(),opt={...settings,breathing:1,turnLook:1};
 const cues={nz:50,ny:-20,nx:-40,p:9,q:-9,r:9,surface:1,impact:1,towRelease:1};
 const h=run(eye,cues,120,opt);
 assert.ok(Math.abs(h.fore)<=.015&&Math.abs(h.sway)<=.022&&Math.abs(h.heave)<=.02);
 const before={...h};eye.update(0,{},opt);assert.deepEqual(h,before);
 run(eye,{r:Infinity,nx:NaN,nz:NaN,bankRad:NaN},60,opt);
 assert.ok(Object.values(h).every(Number.isFinite));
 eye.reset();assert.ok(still(eye));
});

import {presets} from '../src/ui/immersion.js';

test('a moderate pull and roll clearly separate all three presets',()=>{
 const [comfort,realistic,full]=Object.values(presets).map(options=>{
  const eye=createPilotHeadMotion();
  run(eye,{nz:1},480,options);
  for(let i=0;i<36;i++)eye.update(dt,{nz:1.3,p:.35,bankRad:.35*i*dt},options);
  return eye.state;
 });
 for(const axis of ['heave','roll']){
  assert.ok(Math.abs(realistic[axis])>3*Math.abs(comfort[axis]));
  assert.ok(Math.abs(full[axis])>2*Math.abs(realistic[axis]));
 }
 assert.ok(full.heave<-.01&&full.heave>-.02);
});

test('bank stabilization follows sustained bank without requiring auto look',()=>{
 const eye=createPilotHeadMotion();
 const bank={bankRad:.6};
 assert.ok(run(eye,bank,240).roll<-.04);
 assert.equal(eye.state.yaw,0);
 run(eye,{...bank,manualLook:true},300);
 assert.ok(Math.abs(eye.state.roll)<.001);
 eye.reset();
 run(eye,bank,240,{...settings,head:0});
 assert.ok(still(eye));
});

test('sustained motor vibration tracks RPM and high-speed pressure fades in a glide',()=>{
 function measure(input,options=settings){
  const eye=createPilotHeadMotion(),model=createFlightCues();
  let energy=0,crossings=0,previous=0;
  for(let i=0;i<480;i++){
   const h=eye.update(dt,model.step(dt,input),options);
   if(i>=240){
    energy+=h.heave**2;
    if(h.heave>0&&previous<=0)crossings++;
   }
   previous=h.heave;
  }
  return {rms:Math.sqrt(energy/240),crossings};
 }
 const low=measure({rpm:1200}),high=measure({rpm:2400});
 assert.ok(high.rms>low.rms&&low.rms>.0001);
 assert.ok(Math.abs(low.crossings-10)<=1&&Math.abs(high.crossings-20)<=1);
 assert.equal(measure({qbarPsf:18}).rms,0);
 assert.ok(measure({qbarPsf:60}).rms>.00002);
 assert.equal(measure({rpm:3000,qbarPsf:60},{...settings,vibration:0}).rms,0);
});

test('shoulder follows actual lateral load, reverses symmetrically and releases',()=>{
 const a=createPilotHeadMotion(),b=createPilotHeadMotion();
 const left=run(a,{ny:.18},120).sway;
 assert.ok(left>.01);
 assert.equal(run(b,{ny:-.18},120).sway,-left);
 assert.ok(run(a,{},36).sway>.001);
 assert.ok(Math.abs(run(a,{},480).sway)<1e-7);
});
