// Repeatable unpowered glides with identical contact data and different weather
// samplers. This isolates the coupling from M0's renderer-dependent contact.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {addMeTanks} from '../aircraft/as33-me/master-systems.js';
import {electricAirframe} from '../aircraft/as33-me/drive.js';
import {withTowHook} from '../src/flight/aerotow-physics.js';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
import {syncPhysicsGround} from '../src/scenery/terrain/terrain-physics.js';
import {createFlightClock,flightStepSeconds as dt} from '../src/simulation/flight-clock.js';

const xml=readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
const model=withTowHook(addMeTanks(electricAirframe(xml)));
const blend=1-Math.exp(-dt/.25);
export async function glide(terrain,weather,fps){
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',model);
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(dt);
  assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  const position={x:0,y:1500,z:0};
  const origin=terrain.frame.toGeographic(0,0);
  set('ic/lat-gc-deg',origin.lat);
  set('ic/long-gc-deg',origin.lon);
  set('ic/terrain-elevation-ft',terrain.elevationMsl(0,0)/.3048);
  set('ic/h-sl-ft',terrain.frame.toMsl(position.y)/.3048);
  set('ic/psi-true-deg',112);
  set('gear/gear-cmd-norm',0);
  set('gear/gear-pos-norm',0);
  const trim=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:58});
  assert(trim.converged);
  weather.configure({atmosphere:'fair',terrainFlow:true,windMps:6,windFrom:270,turbulence:0,hourOfDay:14});
  const clock=createFlightClock(),hash=createHash('sha256');
  let tick=0,target,wind,minClearance=Infinity,maxEast=0;
  for(let frame=0;frame<300*fps;frame++){
   const count=clock.advance(1/fps,1);
   for(let i=0;i<count;i++,tick++){
    const ground=terrain.elevationMsl(position.x,position.z);
    assert(syncPhysicsGround(sim,ground));
    weather.setTime(900+tick*dt);
    if(tick%12===0)target=weather.sample(position);
    wind??={...target};
    for(const key of ['east','north','up'])wind[key]+=(target[key]-wind[key])*blend;
    set('atmosphere/wind-east-fps',wind.east/.3048);
    set('atmosphere/wind-north-fps',wind.north/.3048);
    set('atmosphere/wind-down-fps',-wind.up/.3048);
    set('fcs/elevator-cmd-norm',trim.elevator);
    assert(sim.run());
    position.x+=get('velocities/v-east-fps')*.3048*dt;
    position.z-=get('velocities/v-north-fps')*.3048*dt;
    position.y=terrain.frame.toSceneY(get('position/h-sl-ft')*.3048);
    assert(Object.values(position).every(Number.isFinite));
    maxEast=Math.max(maxEast,position.x);
    minClearance=Math.min(minClearance,terrain.frame.toMsl(position.y)-ground);
    if(tick%12===0)hash.update(JSON.stringify([position,ground,wind.east,wind.north,wind.up]));
   }
  }
  assert.equal(tick,36000);
  assert.ok(minClearance>0&&maxEast>8000,JSON.stringify({minClearance,maxEast,position}));
  return {tick,position,minClearance,maxEast,digest:hash.digest('hex')};
 }finally{sim.destroy();}
}
