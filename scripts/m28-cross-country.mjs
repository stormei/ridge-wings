// Coupled AS 33 Me integration, fixed step, with the same air refresh and
// filtering as updateWeatherProfiled. Guidance follows the M27 corridor.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {glide} from './m27-cross-country.mjs';
import {field} from './m28-field.mjs';
import {flightStepSeconds as dt} from '../src/simulation/flight-clock.js';

import {createThermalWingLift,thermalWingLiftSlopes,sampleWingAir,thermalRollProperty} from '../src/flight/thermal-wing-lift.js';
import {createVariometer} from '../src/flight/variometer.js';
import {createAirBumps} from '../src/flight/air-bumps.js';

const m30=process.argv.includes('--m30');
const wave=process.argv.includes('--wave');
const startMsl=Number(process.argv.find(x=>x.startsWith('--msl='))?.slice(6)??2100);
const dir=m30?`tmp/m30/${wave?'wave':'thermal'}-${startMsl}`:process.argv.includes('--final')
 ? `tmp/m29-final/${wave?'wave':'thermal'}-${startMsl}`
 : wave?'tmp/m29/wave':process.argv.includes('--m29')?'tmp/m29':'tmp/m28';
mkdirSync(dir,{recursive:true});
const guided=!process.argv.includes('--straight');
assert(startMsl>583&&startMsl<=4800);
// Stable preset veers 8 degrees and multiplies speed by 1.15 aloft.
// Set the nearest selectable speed to the 14 March upper wind.
const w=field(wave?{atmosphere:'stable',windFrom:217,windMps:27*.514444,
 cover:.12,cloudBase:875,turbulence:.32}:{}),course=112*Math.PI/180;
const wings=m30?createThermalWingLift(p=>w.sample(p,false).up,thermalWingLiftSlopes.as33,{as33:true}):null;
const bumps=createAirBumps(),vario=createVariometer();
let minRoll=0,maxRoll=0,peakBump=0;
const ranges={},blend=1-Math.exp(-dt/.25);
let steer=0,desired=0,decision=0;
const crossTrack=(x,z)=>x*Math.cos(course)+z*Math.sin(course);
function chooseHeading({x,y,z}){
 // Diagnostic pilot with perfect knowledge of the current air at lookahead
 // points. Penalize large detours and keep the route within a narrow corridor.
 let best=-Infinity;
 for(const angle of [-.6,-.4,-.2,0,.2,.4,.6]){
  let score=-Math.abs(angle)*.45-Math.abs(angle-steer)*.45;
  for(const distance of [300,650,1100]){
   const p={x:x+distance*Math.sin(course+angle),y:y-distance/55,z:z-distance*Math.cos(course+angle)};
   const a=w.sample(p,false);
   score+=a.up*.3-Math.max(0,500-a.agl)*.01;
   score-=Math.abs(crossTrack(p.x,p.z))*.00025;
  }
  if(score>best){best=score;desired=angle;}
 }
}
const profile=[];
let travelled=0,prevX=0,prevZ=0;
let target,filtered,next=0,cloud=0,samples=0,lifting=0,sinking=0,gain=0,prior;
function air({time,x,y,z,ground,set,get}){
 travelled+=Math.hypot(x-prevX,z-prevZ);
 prevX=x;prevZ=z;
 const p={x,y,z};
 w.setTime(time);
 if(time>=next){
  if(time>=cloud){
   w.cloudSources({...p,y:wave?875:971.25});
   cloud=time+.5;
  }
  target=w.sample(p);samples++;
  if(wings)sampleWingAir(wings,p,get);
  next=time+.1;
  for(const key of ['thermal','ridge','wave','rotorUp','east','north','up']){
   const v=target[key];
   assert(Number.isFinite(v));
   const r=ranges[key]??=[Infinity,-Infinity];
   r[0]=Math.min(r[0],v);r[1]=Math.max(r[1],v);
  }
  if(samples%5000===0)console.log('km, MSL',Math.hypot(x,z)/1000,y+583);
 }
 filtered??={...target};
 for(const k of ['east','north','up'])filtered[k]+=(target[k]-filtered[k])*blend;
 set('atmosphere/wind-east-fps',filtered.east/.3048);
 set('atmosphere/wind-north-fps',filtered.north/.3048);
 set('atmosphere/wind-down-fps',-filtered.up/.3048);
 if(Math.abs(get('atmosphere/wind-down-fps')*.3048+filtered.up)>1e-5)throw Error('Wind write failed');
 if(wings){
  const roll=wings.step(dt);
  set(thermalRollProperty,roll);
  minRoll=Math.min(minRoll,roll);maxRoll=Math.max(maxRoll,roll);
  bumps.step(dt,target);
  peakBump=Math.max(peakBump,bumps.level);
  vario.update({altitudeM:y+583,tasMps:get('velocities/vt-fps')*.3048,dt});
 }
 if(time>=profile.length){
  const row=[time,Math.hypot(x,z),y+583,ground,filtered.up,target.rotorUp];
  if(wings)row.push(wings.coefficient,bumps.level,vario.read().audio,vario.read().electronic);
  profile.push(row);
 }
 if(filtered.up>.5)lifting+=dt;
 if(filtered.up<-.5)sinking+=dt;
 if(prior!=null)gain+=Math.max(0,y-prior);
 prior=y;
 if(guided&&time>=decision){
  decision=time+5;
  chooseHeading(p);
 }
 steer+=Math.max(-.035*dt,Math.min(.035*dt,desired-steer));
 const cross=filtered.east*Math.cos(course+steer)-filtered.north*Math.sin(course+steer);
 return steer-Math.asin(Math.max(-.3,Math.min(.3,cross/Math.max(22,get('velocities/vt-fps')*.3048))));
}
try{
 await glide({air,wingAir:m30,startMsl,output:dir+'/'+(guided?'coupled':'straight')+'.json'});
 if(wings)assert(minRoll<0&&maxRoll>0&&peakBump>0);
 assert(samples>15000&&lifting>1&&sinking>1&&gain>0);
}finally{
 const mode=guided?'guided':'straight';
 writeFileSync(dir+'/'+mode+'-profile.json',JSON.stringify(profile));
 if(wings)console.log({minRoll,maxRoll,peakBump});
 console.log({ranges,samples,lifting,sinking,gain,travelled});
}
