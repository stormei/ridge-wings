// Diagnostic pilot. No state writes after trim except controls, ground and wind.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
import {syncPhysicsGround} from '../src/scenery/terrain/terrain-physics.js';
import {flightStepSeconds as dt} from '../src/simulation/flight-clock.js';
import {model,ground} from './m27-cross-country.mjs';
import {field,terrain} from './m28-field.mjs';
import {withAs33WingAir,createThermalWingLift,thermalWingLiftSlopes,sampleWingAir,thermalRollProperty} from '../src/flight/thermal-wing-lift.js';
import {createAirBumps} from '../src/flight/air-bumps.js';
import {createFlightCues} from '../src/flight/flight-cues.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {createFlightFeedback,defaultRumble,mixRumble} from '../src/flight/gamepad-feedback.js';
import {createCockpitHeadMotion} from '../src/rendering/cockpit/cockpit-head-motion.js';
import {airflowProfile,createHardwareProfile,createLoadRumble} from '../src/audio/airflow-audio.js';
import {createPilotHeadMotion} from '../src/flight/pilot-head.js';
import {presets} from '../src/ui/immersion.js';
const immersion=process.argv.includes('--m67')?presets.Realistic:undefined;
const hardware=createHardwareProfile();
const contact={heaveMm:0,rolling:0,braking:0};
const mixed=process.argv.includes('--mixed'),dir=immersion?'tmp/m67-return':'tmp/m30-final';
mkdirSync(dir,{recursive:true});
const rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const course=112*rad,runway=120*rad,ux=Math.sin(runway),uz=-Math.cos(runway);
const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
const fair=field({atmosphere:'fair',windFrom:300,windMps:10,cloudBase:1375,turbulence:.38});
// Optional synthetic weather transition. Use the same mixture at the
// centre and both wings, before filtering the resulting air into JSBSim.
const stable=field({atmosphere:'stable',windFrom:217,windMps:27*.514444,cover:.12,cloudBase:875,turbulence:.32});
let fraction=0;
function sample(p,evolve){
 const a=fair.sample(p,evolve);
 if(fraction===0)return a;
 const b=stable.sample(p,evolve);
 for(const key of ['east','north','up','thermal','ridge','wave','rotorUp','turbulence']){
  a[key]+=(b[key]-a[key])*fraction;
 }
 return a;
}
const wings=createThermalWingLift(p=>sample(p,false).up,thermalWingLiftSlopes.as33,{as33:true});
const cues=createFlightCues(),bumps=createAirBumps(),head=immersion?createPilotHeadMotion():createCockpitHeadMotion(),loads=createLoadRumble();
const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
const profile=[],feedback=createFlightFeedback();
let pulses=0,heavy=0,fine=0,landingPulse=0;
const pad={id:'Xbox test',index:0,vibrationActuator:{effects:['dual-rumble'],playEffect(type,params){
 assert.equal(type,'dual-rumble');
 pulses++;
 heavy=Math.max(heavy,params.strongMagnitude);
 fine=Math.max(fine,params.weakMagnitude);
 if(touch)landingPulse=Math.max(landingPulse,params.strongMagnitude);
 return 'complete';
}}};
let stopped=false;
const peak={thermal:0,wave:0,turbulence:0,ridge:0,rotorUp:0};
let x=0,z=0,inbound=false,air,wind;
let distance=0,touch=null,peakImpact=0;
try{
 sim.writeDataFile('aircraft/as33/as33.xml',withAs33WingAir(model));
 sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
 sim.setDt(dt);
 assert(sim.loadModel('as33'));
 set('ic/lat-gc-deg',62.235-z/111320);
 set('ic/long-gc-deg',8.245278+x/51800);
 set('ic/terrain-elevation-ft',terrain.elevationMsl(x,z)/.3048);
 set('ic/h-sl-ft',3450/.3048);
 set('ic/psi-true-deg',112);
 set('gear/gear-cmd-norm',0);set('gear/gear-pos-norm',0);
 const trim=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:58});
 assert(trim.converged);console.log(trim);
 for(let tick=0;tick<720000;tick++){
  const time=tick*dt,y=get('position/h-sl-ft')*.3048-583,p={x,y,z},range=Math.hypot(x,z);
  const h=terrain.elevationMsl(x,z)??ground(x,z);
  assert(syncPhysicsGround(sim,h));
  fair.setTime(time);
  if(mixed){
   const t=clamp(Math.min((time-120)/180,(980-time)/180),0,1);
   fraction=t*t*(3-2*t);
   stable.setTime(time);
  }
  if(tick%12===0){
   if(tick%60===0){
    fair.cloudSources({...p,y:1375});
    if(fraction>0)stable.cloudSources({...p,y:875});
   }
   air=sample(p,true);sampleWingAir(wings,p,get);
  }
  wind??={east:0,north:0,up:0};
  for(const k of ['east','north','up'])wind[k]+=(air[k]-wind[k])*-Math.expm1(-dt/.25);
  set('atmosphere/wind-east-fps',wind.east/.3048);
  set('atmosphere/wind-north-fps',wind.north/.3048);
  set('atmosphere/wind-down-fps',-wind.up/.3048);
  set(thermalRollProperty,wings.step(dt));bumps.step(dt,air);
  const along=x*ux+z*uz,cross=x*uz-z*ux;
  const psi=get('attitude/psi-rad'),bank=get('attitude/phi-rad'),theta=get('attitude/theta-rad');
  const cas=get('velocities/vc-kts'),tas=get('velocities/vt-fps')*.3048,vs=get('velocities/h-dot-fps')*.3048;
  if(range>=52500)inbound=true;
  const final=inbound&&along<5200;
  const track=final?runway+Math.PI+Math.atan2(-cross,clamp(along*.18,85,600)):
   inbound?Math.atan2(ux*4400-x,z-uz*4400):course;
  const lateral=wind.east*Math.cos(track)-wind.north*Math.sin(track);
  const target=track-Math.asin(clamp(lateral/Math.max(tas,15),-.6,.6));
  const error=Math.atan2(Math.sin(target-psi),Math.cos(target-psi));
  const limit=final&&y<12?.08:.53;
  const desiredBank=touch?0:clamp(error*1.55,-limit,limit);
  set('fcs/aileron-cmd-norm',clamp(desiredBank-bank-.28*get('velocities/p-rad_sec'),-.55,.55));
  const gear=inbound&&along<6500;
  set('gear/gear-cmd-norm',+gear);
  const approach=inbound&&along<15000;
  const slope=.09;
  // Extra clearance over the ridge before entering the runway valley.
  const path=slope*(along-315)+1+clamp((along-5200)*.065,0,240);
  const flare=final?clamp((8-y)/5,0,1):0;
  const brake=approach?clamp(.27+(y-path)*.024+vs*.035,0,1):0;
  set('fcs/speedbrake-cmd-norm',touch?1:brake*(1-.8*flare));
  const speed=gear?49:60;
  const pitch=.092+(cas-speed)*.012+.018*Math.abs(bank)+flare*clamp(.095-.12*(vs+.6),0,.38);
  set('fcs/elevator-cmd-norm',clamp(trim.elevator+1.25*(theta-pitch)+.48*get('velocities/q-rad_sec'),-.8,.8));
  set('fcs/left-brake-cmd-norm',touch?.65:0);
  assert(sim.run());
  const east=get('velocities/v-east-fps')*.3048,north=get('velocities/v-north-fps')*.3048;
  x+=east*dt;z-=north*dt;distance+=Math.hypot(east,north)*dt;
  const wow=get('gear/wow')>.5,groundMps=get('velocities/vg-fps')*.3048;
  const a=get('aero/alpha-deg'),spoiler=get('fcs/speedbrake-pos-norm');
  const c=cues.step(dt,{ground:wow,verticalMps:get('velocities/h-dot-fps')*.3048,groundMps,
   gearLoad:-get('forces/fbz-gear-lbs')/get('inertia/weight-lbs'),wheelBrake:get('fcs/left-brake-cmd-norm'),
   nx:get('accelerations/Nx'),ny:get('accelerations/Ny'),bankRad:bank,
   p:get('velocities/p-rad_sec'),q:get('velocities/q-rad_sec'),r:get('velocities/r-rad_sec'),
   nz:get('accelerations/Nz'),wingRoll:wings.coefficient,airBump:bumps.level,qbarPsf:get('aero/qbar-psf'),
   alphaDeg:a,stallHysteresis:get('aero/stall-hyst-norm'),airbrake:spoiler});
  const eye=head.update(dt,c,immersion);
  peakImpact=Math.max(peakImpact,c.impact);
  if(tick%2===0)feedback.update(pad,defaultRumble,time*1000,c,immersion);
  if(tick%8===0){
   for(const key in peak)peak[key]=Math.max(peak[key],key==='rotorUp'?Math.abs(air[key]):air[key]);
   const rumble=mixRumble(c,immersion?.ground,{},!!immersion);
   const input={immersion,feedback:immersion?c:null,dynamicBrakes:true,airspeedKts:cas,alphaDeg:a,betaDeg:get('aero/beta-deg'),airbrake:spoiler,
    separation:c.separation,loadFactor:c.nz,airBump:c.roughAir,loadRumble:loads.update(c.nz,dt*8)};
   const audio=airflowProfile(input);
   if(immersion){
    const sound=hardware.update(input,dt*8);
    if(wow){
     contact.heaveMm=Math.max(contact.heaveMm,Math.abs(eye.heave*1000));
     contact.rolling=Math.max(contact.rolling,sound.rolling);
     contact.braking=Math.max(contact.braking,sound.friction);
    }
   }
   profile.push([time,distance,y+583,h,air.thermal,air.wave,air.turbulence,rumble.strong,rumble.weak,eye.heave*1000,audio.pressure,along,cross,cas,c.roughAir,spoiler]);
  }
  if(touch||wow){
   const dx=x-BJORLI_RUNWAY.centerX,dz=z-BJORLI_RUNWAY.centerZ;
   assert(Math.abs(dx*ux+dz*uz)<425&&Math.abs(dx*uz-dz*ux)<6,'Outside Bjorli runway');
  }
  if(wow&&!touch){
   assert(inbound&&distance>100000&&get('gear/gear-pos-norm')>.99&&Math.abs(vs)<1.5);
   touch={time,distance,along,cross,vs,cas,bank:bank/rad};console.log('contact',touch);
  }
  if(touch&&wow&&Math.hypot(east,north)<1){
   stopped=true;
   console.log('rollout',{time,distance,along,cross,peakImpact,peak,pulses,heavy,fine,landingPulse});
   break;
  }
  assert(Math.abs(bank)<1&&y+583>=h-.2&&(!touch||time-touch.time<50));
 }
 if(immersion){
  console.log('contact cues',contact);
  assert(contact.heaveMm>0&&contact.heaveMm<=20&&contact.rolling>0&&contact.braking>0);
 }
 assert(stopped&&peak.thermal>1&&peak.turbulence>.05&&peak.wave>(mixed?.8:.05));
 assert(landingPulse>.1&&fine>.05&&heavy<=defaultRumble&&fine<=defaultRumble);
}finally{
 feedback.stop();
 writeFileSync(dir+'/'+(mixed?'mixed':'flight')+'.json',JSON.stringify(profile));
 sim.destroy();
}
