import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanInputSettings} from '../src/flight/input-settings.js';
import {createFlightFeedback,createRumbleMixer,defaultRumble,rumbleActuator} from '../src/flight/gamepad-feedback.js';

const glide={ground:false,groundMps:29,speedKts:57,nz:1,verticalMps:-.6,airbrake:0,rpm:0};
const roll={...glide,ground:true,verticalMps:0};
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

test('smooth glide and parking stay quiet, warning and load cues follow telemetry',()=>{
 const sample=changes=>createRumbleMixer()(0,{...glide,...changes});
 assert.deepEqual(sample({}),silent);
 assert.deepEqual(sample({ground:true,groundMps:0,stalled:true,buffeting:true}),silent);
 assert.ok(sample({ground:true}).strong>0);
 assert.ok(sample({stalled:true}).weak>sample({buffeting:true}).weak);
 assert.ok(sample({overspeed:true}).weak>0);
 assert.ok(sample({airbrake:1}).weak>0);
 assert.equal(sample({airbrake:1,speedKts:0}).weak,0);
 assert.ok(sample({nz:2}).strong>0);
 assert.ok(sample({rpm:2700}).weak>0);
 const mix=createRumbleMixer();
 mix(0,glide);
 const gust=mix(50,{...glide,nz:1.3});
 assert.ok(gust.strong>mix(250,{...glide,nz:1.3}).strong);
});

test('touchdown uses the last descent rate, decays, ignores bounce and stale samples',()=>{
 const mix=createRumbleMixer();
 mix(0,{...glide,verticalMps:-3});
 const impact=mix(50,roll);
 assert.equal(impact.strong,1);
 mix(100,glide);
 assert.ok(mix(200,roll).strong<impact.strong);
 const taxi=createRumbleMixer()(0,roll);
 assert.deepEqual(mix(600,roll),createRumbleMixer()(600,roll));
 const soft=createRumbleMixer();
 soft(0,glide);
 const light=soft(50,roll);
 assert.ok(light.strong>taxi.strong&&light.strong<impact.strong);
 soft(100,glide);
 assert.deepEqual(soft(1000,roll),createRumbleMixer()(1000,roll));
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
  assert.ok(pulse.duration===180);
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

test('flight confirms once when the selected pad first becomes available, respects mute and pause',()=>{
 const feedback=createFlightFeedback(),pad=controller();
 feedback.resetFlight(true);
 feedback.update(null,1,0,glide);
 feedback.update(pad,0,100,glide);
 assert.deepEqual(pad.calls,[]);
 feedback.update(pad,.6,200,glide);
 feedback.update(pad,.6,420,glide);
 assert.deepEqual(pad.calls,[{effect:'dual-rumble',duration:350,startDelay:0,strongMagnitude:.6,weakMagnitude:.48}]);
 feedback.stop();
 feedback.update(pad,.6,700,glide);
 assert.equal(pad.calls.length,2);
 assert.equal(pad.calls[1],'reset');
});

test('moderate curved stick inputs and glider airbrakes drive both grips at default strength',()=>{
 for(const state of [{aileron:.25},{airbrake:1}]){
  const pad=controller();
  createFlightFeedback().update(pad,defaultRumble,0,{...glide,...state});
  const pulse=pad.calls[0];
  assert.ok(pulse.strongMagnitude>.15&&pulse.weakMagnitude>.1);
 }
 assert.deepEqual(createRumbleMixer()(0,{...glide,ground:true,speedKts:0,groundMps:0,aileron:1}),silent);
});

test('airflow loads controls, spoilers and sideslip, while centred coordinated flight is quiet',()=>{
 const sample=changes=>createRumbleMixer()(0,{...glide,qbarPsf:12,...changes});
 for(const changes of [{aileron:.3},{elevator:.3},{rudder:.5},{airbrake:.5},{betaDeg:10}]){
  const slow=sample({...changes,qbarPsf:4}),fast=sample(changes);
  assert.ok(fast.weak>slow.weak&&slow.weak>0);
  assert.deepEqual(sample({...changes,qbarPsf:0}),silent);
 }
 assert.deepEqual(sample({qbarPsf:45,betaDeg:2}),silent);
 assert.equal(sample({betaDeg:10}).weak,sample({betaDeg:-10}).weak);
});

test('a gust fades to a lighter sustained load with similar response at 30, 60 and 120 Hz',()=>{
 const results=[30,60,120].map(hz=>{
  const mix=createRumbleMixer();
  mix(0,glide);
  let peak=0,settled;
  for(let i=1;i<=2*hz;i++){
   const signal=mix(1000*i/hz,{...glide,nz:1.7});
   peak=Math.max(peak,signal.strong);
   settled=signal.strong;
  }
  assert.ok(peak>.7&&settled>.1&&settled<.2);
  return settled;
 });
 assert.ok(Math.max(...results)-Math.min(...results)<.001);
});

test('a short load spike between motor commands is still felt on the next pulse',()=>{
 const feedback=createFlightFeedback(),pad=controller();
 feedback.update(pad,.6,0,glide);
 feedback.update(pad,.6,30,{...glide,nz:1.6});
 feedback.update(pad,.6,50,glide);
 assert.deepEqual(pad.calls,[]);
 feedback.update(pad,.6,90,glide);
 assert.ok(pad.calls[0].strongMagnitude>.2);
});

test('gear end stops give single short impacts in each direction, never on initialization',()=>{
 const mix=createRumbleMixer(),at=(ms,gear)=>mix(ms,{...glide,gear}).strong;
 assert.equal(at(0,1),0);
 assert.equal(at(100,.6),0);
 const up=at(200,0);
 assert.ok(up>.3&&at(300,0)<up);
 at(500,.5);
 const down=at(600,1);
 assert.ok(down>up&&at(700,1)<down);
 assert.equal(at(1200,1),0);
});

test('runway texture follows distance and braking adds a left trigger cue only while rolling',()=>{
 const at=(ms,groundMps,wheelBrake=0)=>{
  const mix=createRumbleMixer();
  mix(0,roll);
  return mix(ms,{...roll,groundMps,wheelBrake});
 };
 const coast=at(100,20),brake=at(100,20,1);
 assert.ok(brake.leftTrigger>coast.leftTrigger&&brake.strong>coast.strong);
 assert.equal(brake.rightTrigger,coast.rightTrigger);
 assert.equal(at(100,0,1).leftTrigger,0);
 assert.equal(createRumbleMixer()(0,{...glide,wheelBrake:1}).leftTrigger,0);
 // Two metres travelled in both cases. Remove the speed-dependent amplitude.
 assert.ok(Math.abs(at(100,20).weak/19-at(200,10).weak/9)<1e-10);
 assert.notEqual(at(100,20).weak,at(200,20).weak);
});

test('buffet builds progressively and overspeed has a separate double beat',()=>{
 const sample=(ms,changes)=>createRumbleMixer()(ms,{...glide,...changes}).weak;
 const approach=sample(0,{alphaDeg:11.5}),onset=sample(0,{alphaDeg:13,buffeting:true});
 assert.ok(approach>0&&onset>approach&&sample(0,{stalled:true})>onset);
 const beats=[0,180,300,550,950,1000].map(ms=>sample(ms,{overspeed:true})>.6);
 assert.deepEqual(beats,[true,false,true,false,false,true]);
});
