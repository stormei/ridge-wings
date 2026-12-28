import test from 'node:test';
import assert from 'node:assert/strict';
import {airflowProfile,createHardwareProfile} from '../src/audio/airflow-audio.js';
import {createFlightCues} from '../src/flight/flight-cues.js';

test('AS 33 consumes measured flight cues, with a separate exterior mix',()=>{
  const cues=createFlightCues(),feedback=cues.state;
  const input={airspeedKts:55,feedback,ventilation:1};
  const calm=airflowProfile(input);
  const outside=airflowProfile({...input,cockpit:false});
  assert.ok(outside.master>0&&outside.master<calm.master);
  assert.equal(outside.vent,0);
  assert.ok(calm.vent>0);
  assert.equal(calm.wake,0);
  for(const extra of [{gear:1},{betaDeg:15},{mastTravel:12},{feedback:{tow:.5}}]){
    assert.ok(airflowProfile({...input,...extra}).wake>0);
  }
  cues.step(1/120,{qbarPsf:10});
  for(let i=0;i<24;i++)cues.step(1/120,{nz:1.6,alphaDeg:15,qbarPsf:10,airBump:.25});
  const upset=airflowProfile(input);
  assert.ok(upset.buffet>calm.buffet&&upset.pressure>calm.pressure);
  assert.ok(createHardwareProfile().update(input,1/60).creak>0);
  for(let i=0;i<600;i++)cues.step(1/120,{nz:1.6,qbarPsf:10});
  assert.ok(airflowProfile(input).buffet<.001);
  assert.equal(createHardwareProfile().update(input,1/60).creak,0);
});

test('hardware follows travel, detents and direction without false reset or pause events',()=>{
  const h=createHardwareProfile();
  const input={feedback:{},gear:1,mastTravel:0,flap:4};
  const step=(changes,dt=1/60)=>h.update(Object.assign(input,changes),dt);
  assert.equal(step({}).strike,0);
  assert.ok(step({gear:.99}).linkage>0);
  assert.ok(step({gear:0}).strike>0);
  assert.equal(step({}).strike,0);
  const extending=step({mastTravel:.02});
  assert.ok(extending.actuator>0);
  const extendHz=extending.actuatorHz;
  assert.notEqual(step({mastTravel:.01}).actuatorHz,extendHz);
  assert.ok(step({mastTravel:0}).strike>0);
  assert.equal(step({}).actuator,0);
  assert.ok(step({trim:.002}).linkage>0);
  assert.ok(step({airbrake:.1}).linkage>0);
  assert.ok(step({airbrake:0}).strike>0);
  assert.ok(step({flap:3}).strike>0);
  assert.ok(step({canopyOpen:.1}).linkage>0);
  assert.ok(step({canopyOpen:0}).strike>0);
  assert.ok(step({windowOpen:.5}).linkage>0);
  assert.ok(step({windowOpen:1}).strike>0);
  assert.ok(step({instrumentPower:true}).strike>0);
  assert.equal(step({instrumentPower:true}).strike,0);
  h.reset();
  assert.equal(step({gear:1}).strike,0);
  assert.equal(step({gear:0},.75).strike,0);
  step({active:false});
  assert.equal(step({gear:1,active:true}).strike,0);
});

test('mechanical, ground and aerodynamic gains are independent',()=>{
  const feedback={surface:.4,impact:.6,braking:.5,towRelease:.8,load:.65,buffet:.5};
  const immersion={aerodynamic:0};
  const input={immersion,feedback,airspeedKts:50,gear:1,airbrake:1,ventilation:1};
  const audio=airflowProfile(input);
  for(const key of ['airflow','pressure','brake','buffet','wake','vent','glass','windowJet'])assert.equal(audio[key],0);
  const h=createHardwareProfile();
  h.update({feedback:{}},.01);
  const mixed=h.update(input,.01);
  assert.ok(mixed.rolling>0&&mixed.friction>0&&mixed.creak>0&&mixed.strike>0);
  const roll=mixed.rolling;
  feedback.impact=0;
  assert.ok(h.update(input,.01).rolling<roll);
  immersion.ground=0;
  const noGround=h.update(input,.01);
  assert.ok(noGround.creak>0);
  assert.equal(noGround.strike,0);
  assert.equal(noGround.rolling+noGround.friction,0);
  immersion.ground=immersion.aerodynamic=1;
  immersion.mechanical=0;
  const muted=h.update({...input,mastTravel:1},.01);
  assert.equal(muted.creak+muted.strike+muted.shell+muted.actuator+muted.linkage+muted.rolling+muted.friction,0);
  assert.ok(airflowProfile(input).pressure>0);
});

test('cabin airflow follows slip, window opening and airspeed independently',()=>{
  const input={feedback:{},airspeedKts:60,windowOpen:1};
  const normal=airflowProfile(input);
  const fast=airflowProfile({...input,airspeedKts:105});
  assert.ok(fast.glass>normal.glass&&fast.glassHz>normal.glassHz);
  assert.ok(normal.windowJet>0&&normal.vent===0);
  assert.equal(normal.glassPan,0);
  assert.equal(airflowProfile({...input,betaDeg:-10}).glassPan,-airflowProfile({...input,betaDeg:10}).glassPan);
  for(const condition of [{cockpit:false},{airspeedKts:0},{immersion:{aerodynamic:0}}]){
    const muted=airflowProfile({...input,...condition});
    assert.equal(muted.glass+muted.windowJet,0);
  }
});

test('gear lock excites the shell, switch produces a brighter isolated tick',()=>{
  const h=createHardwareProfile(),input={feedback:{},gear:0,instrumentPower:false};
  h.update(input,.02);
  const gear={...h.update({...input,gear:1},.02)};
  const power=h.update({...input,gear:1,instrumentPower:true},.02);
  assert.ok(gear.shell>0&&gear.strikeHz<power.strikeHz);
  assert.ok(power.strike>0&&power.shell===0);
});

test('tow release excites the hook once across the shared pulse and its decay',()=>{
  const h=createHardwareProfile(),cues=createFlightCues();
  const input={feedback:cues.state};
  function sample(attached){
    cues.step(1/120,{towAttached:attached,tensionN:1500});
    return h.update(input,1/120).strike;
  }
  assert.equal(sample(true),0);
  assert.ok(sample(false)>0);
  for(let i=0;i<60;i++)assert.equal(sample(false),0);
  assert.equal(sample(true),0);
  assert.ok(sample(false)>0);
  h.reset();
  assert.equal(sample(false),0);
});

test('seal tone rises with speed, spoiler rush and shudder require their own inputs',()=>{
 const input={feedback:{},airspeedKts:50};
 const slow=airflowProfile(input),fast=airflowProfile({...input,airspeedKts:80});
 assert.ok(fast.sealHz>slow.sealHz&&fast.seal>slow.seal);
 assert.equal(fast.shudder+fast.spoilers,0);
 assert.ok(airflowProfile({...input,airbrake:1}).spoilers>0);
 assert.ok(airflowProfile({...input,feedback:{buffet:.8}}).shudder>0);
 for(const override of [{airspeedKts:0},{cockpit:false},{immersion:{aerodynamic:0}}]){
  const p=airflowProfile({...input,airbrake:1,feedback:{buffet:1},...override});
  assert.equal(p.shudder+p.spoilers+p.seal,0);
 }
});

test('canopy bass follows gliding speed, opens with gusts and respects cabin and mute settings',()=>{
 const glide={feedback:{},airspeedKts:58};
 const wash=change=>airflowProfile({...glide,...change}).canopyWash;
 assert.ok(wash({})>0&&wash({airspeedKts:85})>wash({}));
 assert.ok(wash({feedback:{roughAir:.6}})>wash({}));
 assert.ok(wash({canopyOpen:1})<wash({}));
 for(const change of [{airspeedKts:0},{cockpit:false},{immersion:{aerodynamic:0}},{rumbleMix:0},{feedback:null}])assert.equal(wash(change),0);
});
