import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {model} from './m27-cross-country.mjs';
import {withAs33WingAir} from '../src/flight/thermal-wing-lift.js';
import {ElectricDrive} from '../aircraft/as33-me/drive.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {createMeLaunch,launchRunway} from '../src/flight/me-launch.js';
import {startGroundExercise,groundAirframe,createGroundRun,finalDemand} from '../src/flight/me-ground.js';

import {practicePlan,landingSummary,winds,approaches} from '../src/flight/me-landing.js';

const dt=1/120,airport={elevationM:583,lat:62.235,lon:8.245278};
const runway=launchRunway(BJORLI_RUNWAY,260);

async function land(options){
 const mode='final',plan=practicePlan(runway,options);
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',groundAirframe(withAs33WingAir(model),true));
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(dt);assert.ok(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  const position={},drive=new ElectricDrive(),visual={state:{strap:true,released:[false,false]},panelControls:{actuate(){}},navigation:{stage:'off'},canopyClosed:true};
  startGroundExercise(sim,position,airport,runway,()=>0,mode,plan);
  const l=createMeLaunch(visual,drive,runway,get,position,mode);
  drive.launch=l;
  const g=l.groundRun=createGroundRun(l,get,set,mode,plan);
  l.step(0);
  const controls={aileron:0,rudder:0,elevator:0};
  for(let i=0;i<90*120&&!g.stopped;i++){
   set('atmosphere/wind-east-fps',plan.east/.3048);
   set('atmosphere/wind-north-fps',plan.north/.3048);
   const u=finalDemand(l,get,583);
   for(const [key,rate] of [['aileron',2.8],['elevator',2.35],['rudder',2.5]]){
    const change=Math.min(rate*dt,Math.max(-rate*dt,u[key]-controls[key]));
    u[key]=controls[key]+=change;
   }
   set('fcs/left-brake-cmd-norm',g.before(dt,l.landed?1:0,u.rudder));
   set('fcs/speedbrake-cmd-norm',u.airbrake);
   set('fcs/aileron-cmd-norm',u.aileron*g.authority);
   set('fcs/elevator-cmd-norm',u.elevator);
   set('fcs/rudder-cmd-norm',u.rudder);
   assert.ok(sim.run());
   position.x+=get('velocities/v-east-fps')*.3048*dt;
   position.z-=get('velocities/v-north-fps')*.3048*dt;
   l.step(dt);g.after(dt);

  }
  return {...landingSummary(g),end:l.cross-plan.lane};
 }finally{sim.destroy()}
}

const cases=[...Object.keys(winds).map(wind=>({wind})),
 ...Object.keys(approaches).slice(1).map(profile=>({profile})),{surface:'wet'},{surface:'grass'}];
const results=[];
for(const options of cases){
 const r=await land(options),t=r.touchdown;
 const round=x=>Number(x?.toFixed(2));
 results.push({case:Object.values(options)[0],kt:round(t?.iasKt),sink:round(t?.sinkMps),along:round(t?.alongM),cross:round(t?.offsetM),
  yaw:round(t?.headingErrorDeg),mm:round(r.peakCompressionMm),bounce:r.bounces,roll:round(r.rollM),peak:round(r.peakOffsetM),out:r.excursion,end:round(r.end),stop:r.stopped,loop:r.loop});
}
console.table(results);

// Keep stress results visible even when the coach runs out of rudder.
const byName=Object.fromEntries(results.map(r=>[r.case,r]));
for(const r of results){
 assert.ok(r.stop&&r.mm>0&&r.kt>0&&r.roll>0&&Number.isFinite(r.sink),r.case);
 if(!r.case.endsWith('15'))assert.ok(!r.out&&!r.loop,r.case);
}
assert.ok(byName.calm.sink<1.5&&byName.calm.bounce===0);
assert.ok(byName.hard.sink>byName.calm.sink&&byName.hard.mm>byName.calm.mm);
assert.ok(byName.bounce.bounce>0);
assert.ok(byName.wet.roll>byName.calm.roll&&byName.grass.roll<byName.calm.roll);
assert.ok(byName.slow.kt<byName.calm.kt&&byName.fast.kt>byName.calm.kt);
assert.ok(byName.head.roll<byName.calm.roll&&byName.tail.roll>byName.calm.roll);
console.log('Runway excursions:',results.filter(r=>r.out).map(r=>r.case).join(', ')||'none');
