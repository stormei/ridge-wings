import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanInputSettings} from '../src/flight/input-settings.js';
import {createFlightFeedback,mixRumble,rumbleStrength,defaultRumble,rumbleActuator,playRumble,testSignal,testDuration} from '../src/flight/gamepad-feedback.js';

import {createFlightCues,runwayRoughness} from '../src/flight/flight-cues.js';
const dt=1/120;
const glide=createFlightCues().state;
const roll={...glide,surface:.6};
const sample=(changes={},ticks=120)=>{
 const cues=createFlightCues();
 for(let i=0;i<ticks;i++)cues.step(dt,{qbarPsf:12,...changes});
 return mixRumble(cues.state);
};
const silent={strong:0,weak:0,leftTrigger:0,rightTrigger:0};
function controller(index=0){
 const calls=[];
 const vibrationActuator={
  effects:['dual-rumble'],
  playEffect(effect,params){calls.push({effect,...params});return Promise.resolve('preempted');},
  reset(){calls.push('reset');return Promise.resolve();}
 };
 return {id:'Xbox Wireless Controller',index,vibrationActuator,calls};
}

test('only an explicit browser completion counts as a sent grip test',async()=>{
 for(const result of ['complete','preempted',undefined,false,'error']){
  const actuator={playEffect:async()=>result};
  assert.equal(await playRumble(actuator,.6,testSignal,testDuration,false),
   ['complete','preempted'].includes(result)?result:'failed');
 }
});

test('rumble settings are independent of axis calibration, clamped and preserve off',()=>{
 const settings=cleanInputSettings({rumble:{first:1.2,second:-1,xbox:0,unknown:null,bad:Infinity}});
 assert.deepEqual(settings.rumble,{first:1,second:0,xbox:0});
 assert.deepEqual(settings.profiles,{});
 assert.deepEqual(cleanInputSettings().rumble,{});
 assert.ok(defaultRumble>0&&defaultRumble<1);
});

test('requires a connected actuator with dual rumble, including legacy type-only devices',()=>{
 const pad=controller();
 assert.equal(rumbleActuator(null),null);
 assert.equal(rumbleActuator({}),null);
 assert.equal(rumbleActuator({...pad,connected:false}),null);
 assert.equal(rumbleActuator(pad),pad.vibrationActuator);
 pad.vibrationActuator.effects=['trigger-rumble'];
 assert.equal(rumbleActuator(pad),null);
 delete pad.vibrationActuator.effects;
 pad.vibrationActuator.type='dual-rumble';
 assert.equal(rumbleActuator(pad),pad.vibrationActuator);
});

test('pulses are bounded, rate limited across snapshots and stopped on quiet, disable and disconnect',async()=>{
 const pad=controller(),feedback=createFlightFeedback();
 for(let t=0;t<=180;t+=10){
  feedback.update({...pad},.5,t,{...roll,rpm:3000,airbrake:1});
  await Promise.resolve();
 }
 assert.equal(pad.calls.length,3);
 for(const pulse of pad.calls){
  assert.equal(pulse.effect,'dual-rumble');
  assert.ok(pulse.duration===135);
  assert.ok(pulse.weakMagnitude>0&&pulse.weakMagnitude<=.5);
  assert.ok(pulse.strongMagnitude>0&&pulse.strongMagnitude<=.5);
 }
 feedback.update(pad,.5,270,glide);
 feedback.update(pad,.5,360,glide);
 assert.deepEqual(pad.calls.slice(3),['reset']);
 feedback.update(pad,1,450,roll);
 feedback.update(pad,0,451,roll);
 assert.equal(pad.calls.at(-1),'reset');
 feedback.update(pad,1,500,roll);
 feedback.update(null,1,501,roll);
 assert.equal(pad.calls.at(-1),'reset');
 assert.equal(pad.calls.length,8);
});

test('switching slots resets the old pad and late failures do not silence its replacement',async()=>{
 const first=controller(),next=controller(2),feedback=createFlightFeedback();
 let reject;
 first.vibrationActuator.playEffect=()=>new Promise((_,fail)=>{reject=fail;});
 feedback.update(first,1,0,roll);
 feedback.update(next,1,5,roll);
 assert.deepEqual(first.calls,['reset']);
 reject(new Error('disconnected'));
 await new Promise(resolve=>setImmediate(resolve));
 feedback.update(next,1,105,roll);
 assert.equal(next.calls.length,2);
 feedback.stop();feedback.stop();
 assert.equal(next.calls.length,3);
});

test('blocked output backs off and recovers, including synchronous errors',async()=>{
 for(const throws of [true,false]){
  const pad=controller(),feedback=createFlightFeedback();
  let attempts=0;
  pad.vibrationActuator.playEffect=()=>{attempts++;if(throws)throw Error('blocked');return Promise.reject(Error('blocked'));};
  pad.vibrationActuator.reset=()=>Promise.reject(Error('gone'));
  feedback.update(pad,1,0,roll);
  await new Promise(resolve=>setImmediate(resolve));
  feedback.update(pad,1,100,roll);
  assert.equal(attempts,1);
  feedback.update(pad,1,1600,roll);
  assert.equal(attempts,2);
 }
});

test('Xbox trigger effects include grip feedback and localize airbrakes to RT',()=>{
 const feedback=createFlightFeedback(),pad=controller();
 pad.vibrationActuator.effects.push('trigger-rumble');
 feedback.update(pad,.5,0,{...glide,airbrake:1});
 const pulse=pad.calls[0];
 assert.equal(pulse.effect,'trigger-rumble');
 assert.equal(pulse.leftTrigger,0);
 assert.ok(pulse.rightTrigger>0&&pulse.rightTrigger<=.5);
 assert.ok(pulse.weakMagnitude>0);
 feedback.update(pad,.5,100,roll);
 assert.ok(pad.calls[1].leftTrigger>0&&pad.calls[1].rightTrigger>0);
});

test('a rejected trigger command falls back to dual rumble for the current session',async()=>{
 const feedback=createFlightFeedback(),pad=controller(),types=[];
 pad.vibrationActuator.effects.push('trigger-rumble');
 pad.vibrationActuator.playEffect=async type=>{
  types.push(type);
  if(type==='trigger-rumble')throw new Error('unsupported');
  return 'complete';
 };
 for(const t of [0,100,200]){
  feedback.update(pad,1,t,roll);
  await new Promise(resolve=>setImmediate(resolve));
 }
 assert.deepEqual(types,['trigger-rumble','dual-rumble','dual-rumble']);
});

test('enabling restores master intensity without a launch or resume pulse',()=>{
 const pad=controller(),feedback=createFlightFeedback();
 const settings=cleanInputSettings({rumble:{[pad.id]:.45},rumbleEnabled:{[pad.id]:false}});
 assert.equal(rumbleStrength(settings,pad.id),0);
 settings.rumbleEnabled[pad.id]=true;
 assert.equal(rumbleStrength(settings,pad.id),.45);
 feedback.update(pad,1,0,glide);
 feedback.stop();
 feedback.update(pad,1,100,glide);
 assert.deepEqual(pad.calls,[]);
});

test('smooth air, uniform thermal, parked aircraft and steady turns are quiet',()=>{
 for(const changes of [{},{nz:1.7,aileron:.5,rudder:.5},{thermal:6,verticalMps:5},{overspeed:true},
  {ground:true,groundMps:0,alphaDeg:18,wheelBrake:1},{airbrake:1,qbarPsf:0}]){
  assert.deepEqual(sample(changes),silent);
 }
});

test('light and strong disturbances have irregular, distinct grip levels',()=>{
 const light=sample({airBump:.12}),strong=sample({airBump:.9});
 assert.ok(light.strong>0&&light.weak<.06);
 assert.ok(strong.weak>light.weak&&strong.strong>light.strong);
 const cues=createFlightCues(),levels=[];
 for(const airBump of [.05,.14,.04,.09,.02]){
  levels.push(mixRumble(cues.step(dt,{qbarPsf:12,airBump})).weak);
 }
 assert.equal(new Set(levels).size,5);
 cues.step(dt,{wingRoll:.002});
 assert.ok(cues.state.roughAir>0);
 for(let i=0;i<360;i++)cues.step(dt,{wingRoll:.002});
 assert.equal(cues.state.roughAir,0);
});

test('brief load between motor commands is captured, then sustained load settles',()=>{
 const pad=controller(),feedback=createFlightFeedback(),cues=createFlightCues();
 feedback.update(pad,.6,0,cues.step(dt,{}));
 for(let i=1;i<=12;i++)cues.step(dt,{nz:i===4?1.6:1});
 feedback.update(pad,.6,100,cues.state);
 assert.ok(pad.calls[0].strongMagnitude>.15);
 for(const hz of [30,60,120]){
  const c=createFlightCues();
  c.step(1/hz,{});
  const peak=c.step(1/hz,{nz:1.65}).load;
  assert.ok(peak>.8);
  for(let i=0;i<hz*3;i++)c.step(1/hz,{nz:1.65});
  assert.ok(c.state.load<.001);
 }
});

test('stall onset builds, hysteresis delays recovery and buffet fades',()=>{
 const onset=sample({alphaDeg:11.5}),buffet=sample({alphaDeg:13}),stall=sample({alphaDeg:15});
 assert.ok(onset.weak>0&&onset.weak<buffet.weak&&buffet.weak<stall.weak);
 assert.ok(stall.weak>stall.strong);
 assert.deepEqual(sample({alphaDeg:16,qbarPsf:0}),silent);
 const c=createFlightCues();
 for(let i=0;i<120;i++)c.step(dt,{alphaDeg:15,qbarPsf:8});
 c.step(dt,{alphaDeg:8,stallHysteresis:1,qbarPsf:8});
 assert.ok(c.state.separation>.99);
 for(let i=0;i<30;i++)c.step(dt,{alphaDeg:6,qbarPsf:8});
 assert.ok(c.state.separation>.4&&c.state.separation<.6);
 for(let i=0;i<240;i++)c.step(dt,{alphaDeg:6,qbarPsf:8});
 assert.ok(c.state.buffet<.005);
});

test('touchdown combines pre-contact sink and measured reaction, then suppresses bounces',()=>{
 const landing=(sink,gearLoad)=>{
  const c=createFlightCues();
  c.step(dt,{verticalMps:-sink});
  c.step(dt,{ground:true,gearLoad:1});
  c.step(dt,{ground:true,gearLoad});
  return c;
 };
 const c=landing(2,3),impact=c.state.impact;
 assert.ok(impact>landing(2,1.1).state.impact&&impact>landing(.3,3).state.impact);
 assert.ok(mixRumble(c.state).strong>mixRumble(c.state).weak);
 for(let i=0;i<23;i++)c.step(dt,{verticalMps:-4});
 assert.ok(c.step(dt,{ground:true,gearLoad:5}).impact<impact*.2);
 c.reset();
 assert.equal(c.step(dt,{ground:true,gearLoad:5}).impact,0);
});

test('runway roughness, ground speed and wheel braking shape rolling vibration',()=>{
 const field={widthM:12,headingDeg:90,runwayM:850};
 const paved=runwayRoughness(0,0,field),grass=runwayRoughness(0,0,{...field,surface:'grass'});
 assert.ok(paved<grass&&grass<runwayRoughness(0,10,field));
 const rollAt=(groundMps,roughness,wheelBrake=0)=>sample({ground:true,groundMps,roughness,wheelBrake},1);
 const coast=rollAt(20,paved),brake=rollAt(20,paved,1);
 assert.ok(rollAt(10,paved).strong<coast.strong&&coast.strong<rollAt(20,grass).strong);
 assert.ok(brake.leftTrigger>coast.leftTrigger&&brake.strong>coast.strong);
 assert.equal(brake.rightTrigger,coast.rightTrigger);
 assert.deepEqual(rollAt(0,1,1),silent);
 assert.equal(sample({wheelBrake:1}).leftTrigger,0);
});

test('airbrakes follow dynamic pressure, electric motor tracks RPM and both stay subtle',()=>{
 const low=sample({airbrake:.7,qbarPsf:3}),high=sample({airbrake:.7,qbarPsf:12});
 assert.ok(high.weak>low.weak&&low.weak>0&&high.weak<.16);
 assert.equal(sample({rpm:1500}).weak*2,sample({rpm:3000}).weak);
 assert.ok(sample({rpm:3000}).weak<.2);
});

test('an aerotow release after quiet starts on the first frame with both gains applied',()=>{
 const pad=controller(),feedback=createFlightFeedback();
 const settings={controller:.5,ground:0};
 feedback.update(pad,.6,0,glide,settings);
 feedback.update(pad,.6,16,{...glide,towRelease:1},settings);
 assert.equal(pad.calls.length,1);
 const pulse=pad.calls[0];
 assert.equal(pulse.strongMagnitude,.6*.5*.19);
 assert.equal(pulse.weakMagnitude,.6*.5*.12);
 feedback.update(pad,.6,32,roll,{controller:0});
 assert.equal(pad.calls.at(-1),'reset');
 feedback.update(pad,.6,50,glide,settings);
 assert.equal(pad.calls.length,2);
});

test('ground intensity scales contact and braking while leaving motor and flight cues alone',()=>{
 const contact={...roll,impact:.45,braking:1};
 const full=mixRumble(contact),half=mixRumble(contact,.5);
 for(const key of Object.keys(full))assert.equal(half[key],full[key]*.5);
 const unrelated={motor:.7,airbrake:.6,load:.35};
 assert.deepEqual(mixRumble({...contact,...unrelated},0),mixRumble({...glide,...unrelated}));
 assert.deepEqual(mixRumble(contact,0),silent);
 const pad=controller(),feedback=createFlightFeedback();
 feedback.update(pad,1,0,contact,{ground:0});
 assert.deepEqual(pad.calls,[]);
});

test('a gust between motor commands reaches the next pulse once and a falling envelope stays short',()=>{
 const pad=controller(),feedback=createFlightFeedback();
 const gust={...glide,roughAir:.8};
 feedback.update(pad,1,0,{...glide,motor:.5});
 feedback.update(pad,1,17,gust);
 feedback.update(pad,1,50,{...glide,roughAir:.3});
 assert.equal(pad.calls.length,1);
 feedback.update(pad,1,67,glide);
 assert.equal(pad.calls[1].weakMagnitude,mixRumble(gust).weak);
 feedback.update(pad,1,98,{...glide,roughAir:.3});
 feedback.update(pad,1,134,glide);
 assert.equal(pad.calls[2],'reset');
});

test('a stalled frame or changed ground setting discards a pending touchdown',()=>{
 for(const [now,ground] of [[400,1],[67,0]]){
  const pad=controller(),feedback=createFlightFeedback();
  feedback.update(pad,1,0,roll);
  feedback.update(pad,1,16,{...roll,impact:1});
  feedback.update(pad,1,now,glide,{ground});
  assert.equal(pad.calls[1],'reset');
 }
});

test('M67 keeps steady flight silent and separates changing load, stall, gusts and propulsion',()=>{
 const mix=state=>mixRumble({...glide,...state},1,{},true);
 const cues=createFlightCues();
 for(let i=0;i<240;i++)cues.step(dt,{qbarPsf:12,nz:1.4,verticalMps:3});
 assert.deepEqual(mix(cues.state),silent);
 const load=mix(cues.step(dt,{qbarPsf:12,nz:1.8}));
 assert.ok(load.strong>2*load.weak&&load.strong>.55);
 const light=mix({roughAir:.12}),strong=mix({roughAir:.8}),stall=mix({buffet:.8});
 assert.ok(light.weak<.25&&strong.weak>3*light.weak);
 assert.ok(stall.weak>strong.weak&&stall.strong<strong.strong);
 const idle=mix({motor:.1}),climb=mix({motor:.6}),max=mix({motor:1});
 assert.ok(idle.weak<climb.weak&&climb.weak<max.weak&&climb.weak>2*climb.strong);
 const drag=mix({airbrake:.8});
 assert.ok(drag.weak<climb.weak&&drag.rightTrigger>climb.rightTrigger);
 assert.equal(drag.leftTrigger,0);
});

test('M67 retains contact headroom under power and applies ground and device gains independently',()=>{
 const mix=(state,ground=1)=>mixRumble({...glide,...state},ground,{},true);
 const roll={surface:.22,braking:.4};
 const full=mix(roll),half=mix(roll,.5);
 for(const key of Object.keys(full))assert.equal(half[key],full[key]*.5);
 assert.ok(full.leftTrigger>full.rightTrigger);
 const powered={...roll,motor:.8};
 assert.deepEqual(mix(powered,0),mix({motor:.8}));
 const taxi=mix(powered),soft=mix({...powered,impact:.18}),firm=mix({...powered,impact:.5});
 assert.ok(taxi.strong<soft.strong&&soft.strong<firm.strong&&firm.strong<1);
 const pad=controller(),feedback=createFlightFeedback();
 pad.vibrationActuator.effects.push('trigger-rumble');
 feedback.update(pad,.6,0,{...glide,...powered},{controller:.85,ground:.8});
 const sent=pad.calls[0],expected=mix(powered,.8);
 assert.equal(sent.strongMagnitude,.6*.85*expected.strong);
 assert.equal(sent.weakMagnitude,.6*.85*expected.weak);
 feedback.update(pad,.6,70,{...glide,impact:1,surface:1,braking:1,motor:1},{controller:.85,ground:1});
 for(const key of ['strongMagnitude','weakMagnitude','leftTrigger','rightTrigger']){
  assert.ok(pad.calls[1][key]<=.6*.85);
 }
});
