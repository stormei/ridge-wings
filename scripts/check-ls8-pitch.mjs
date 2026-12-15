import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createThermalPilot} from './ls8-thermal-pilot.mjs';
import {applyLs8LaunchTrim,solveLs8LaunchTrim} from '../src/aircraft/ls8/ls8-launch-trim.js';
import {createThermalWingLift,thermalRollProperty,thermalWingLiftSlopes} from '../src/flight/thermal-wing-lift.js';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
import {createVariometer} from '../src/flight/variometer.js';
import {bjorliElevation,createBjorliTestField,weatherStartTime} from './bjorli-soaring-test-field.mjs';

const scenario=JSON.parse(process.env.FDM_SCENARIO||'{}');
const model=scenario.aircraft==='arcus'?'arcus':'ls8';
const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:!!process.env.FDM_VERBOSE}});
const files=model==='arcus'?['arcus.xml']:['ls8.xml','Systems/ls8-ground_reactions.xml','Systems/ls8-fcs.xml','Systems/ls8-aerodynamics.xml','Systems/ls8-external_reactions.xml'];
for(const name of files){
 let xml=readFileSync(new URL(`../public/jsbsim-data/aircraft/${model}/${name}`,import.meta.url),'utf8');
 for(const [from,to] of JSON.parse(process.env.FDM_XML_REPLACE||'[]'))xml=xml.replace(from,to);
 f.writeDataFile(`aircraft/${model}/${name}`,xml);
}
f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});f.setDt(1/120);if(!f.loadModel(model))throw Error('load failed');
const set=(k,v)=>f.setPropertyValue(k,v),get=k=>f.getPropertyValue(k);
for(const [k,v] of Object.entries({'ic/h-sl-ft':10000,'ic/terrain-elevation-ft':0,'ic/vt-kts':48,'ic/gamma-deg':-1.4,'ic/alpha-deg':3.4,'ic/psi-true-deg':120,'ic/phi-deg':0,'ic/lat-gc-deg':62.235,'ic/long-gc-deg':8.245278,'gear/gear-cmd-norm':0,'/ls8/options/wingtips':0,'/sim/hitches/hook-open':0}))set(k,v);
for(const key of ['/glider/canopy-cmd','/glider/canopy-jettison-cmd','/sim/systems/wingflexer/z-m','/controls/electric/battery-selector-switch'])set(key,0);
if(process.env.FDM_ALPHA)set('ic/alpha-deg',Number(process.env.FDM_ALPHA));
if(process.env.FDM_CAS)set('ic/vc-kts',Number(process.env.FDM_CAS));
if(process.env.FDM_GAMMA)set('ic/gamma-deg',Number(process.env.FDM_GAMMA));
if(process.env.FDM_ALTITUDE)set('ic/h-sl-ft',Number(process.env.FDM_ALTITUDE));
let neutral=Number(process.argv[2]??-.42);set('fcs/elevator-cmd-norm',neutral);set('fcs/pitch-trim-cmd-norm',0);set('fcs/speedbrake-cmd-norm',0);
if(process.env.FDM_BALANCED&&model==='ls8')applyLs8LaunchTrim(set);
for(const [k,v] of Object.entries(scenario.initial||{}))set(k,v);
const regional=scenario.regionalEntry;
const field=regional?createBjorliTestField():null;
const feet=.3048,position={x:0,y:0,z:0};
if(field){
 const core=field.sources({x:0,y:regional.height,z:0}).find(source=>source.id==='0:2');
 if(!core)throw Error('Bjorli audit thermal unavailable');
 position.x=core.x+(regional.side==='left'?1:-1)*core.radius*.73;position.z=core.z+310;
 set('ic/h-sl-ft',(regional.height+bjorliElevation)/feet);
 set('ic/psi-true-deg',0);
 set('ic/lat-gc-deg',62.235-position.z/111320);
 set('ic/long-gc-deg',8.245278+position.x/(111320*Math.cos(62.235*Math.PI/180)));
}
f.runIc();
let launchSolution=null;
if(scenario.solveLaunch){
 const inputs={set,get,runIc:()=>f.runIc()};
 launchSolution=model==='arcus'?solveArcusTrim(inputs):solveLs8LaunchTrim({...inputs,trace:process.env.FDM_DIAG?console.error:undefined});
 if(model==='arcus')neutral=launchSolution.elevator;
}
if(process.env.FDM_DIAG)console.error(Object.fromEntries(['accelerations/udot-ft_sec2','accelerations/wdot-ft_sec2','accelerations/qdot-rad_sec2','inertia/weight-lbs'].map(k=>[k,get(k)])));
if(process.env.FDM_TRIM){f.doTrim(0);neutral=get('fcs/elevator-cmd-norm');console.error('TRIM',neutral,get('ic/alpha-deg'),get('ic/gamma-deg'),get('fcs/pitch-trim-cmd-norm'));}
const samples=[];
let stallAt=null;
const dt=scenario.dt||1/120;f.setDt(dt);
const soaringPilot=scenario.soaring?createThermalPilot(scenario.soaring,get,dt):null;
const entry=scenario.thermalEntry;
position.y=get('position/h-sl-ft')*feet-(field?bjorliElevation:0);
const vario=field?createVariometer():null;
vario?.reset({altitudeM:position.y,tasMps:get('velocities/vt-fps')*feet,verticalMps:get('velocities/h-dot-fps')*feet});
let uniformUp=0;
// Cross the same smooth leading edge in each trial. The mirrored cores
// differ only in their cross-track position. Controls stay at launch trim.
const sampleThermal=({x,z})=>{
 if(entry==='still')return 0;
 if(entry==='uniform')return uniformUp;
 const along=Math.max(0,Math.min(1,(-z-85)/55));
 const across=Math.exp(-.5*((x-(entry==='left'?-55:55))/55)**2);
 return 3.5*along**2*(3-2*along)*across;
};
const wingLift=entry||field?createThermalWingLift(field?p=>field.convectiveAir(p,false).up:sampleThermal,thermalWingLiftSlopes[model]):null;
let nextEntrySample=0,weatherTarget,weatherFiltered;
for(let i=0;i<Math.round((scenario.duration||120)/dt);i++){
 const t=i*dt,commands={'fcs/elevator-cmd-norm':neutral,'fcs/pitch-trim-cmd-norm':0,'fcs/speedbrake-cmd-norm':0};
 for(const event of scenario.events||[])if(t>=event.start&&t<event.end)Object.assign(commands,event.properties);
 // Slow pull to the installed model's CL peak, then promptly unload. This
 // measures onset/recovery, not a held full-aft-input aerobatic manoeuvre.
 if(scenario.stall&&t>=10){
  if(stallAt===null&&get('aero/alpha-deg')>=13)stallAt=t;
  commands['fcs/elevator-cmd-norm']=stallAt===null?Math.max(-.9,neutral-(t-10)*.005):t<stallAt+3?-.2:neutral;
 }
 if(soaringPilot)Object.assign(commands,soaringPilot.commands(t,neutral));
 if(wingLift){
  if(t>=nextEntrySample){
   nextEntrySample=t+.1;
   // Ramp the uniform field in time so both wings always see identical air.
   const ramp=Math.max(0,Math.min(1,(t-3)/2));
   uniformUp=3.5*ramp**2*(3-2*ramp);
   field?.setTime(weatherStartTime+t);
   weatherTarget=field?field.sample(position):{up:sampleThermal(position),east:0,north:0};
   weatherFiltered??=field?{...weatherTarget}:{up:0,east:0,north:0};
   wingLift.sample(position,{heading:get('attitude/psi-rad'),bank:get('attitude/phi-rad'),pitch:get('attitude/theta-rad'),
    span:get('metrics/bw-ft')*feet,airspeed:get('velocities/vt-fps')*feet});
  }
  const blend=-Math.expm1(-dt/.25);
  for(const axis of ['up','east','north'])weatherFiltered[axis]+=(weatherTarget[axis]-weatherFiltered[axis])*blend;
  commands['atmosphere/wind-down-fps']=-weatherFiltered.up/feet;
  commands['atmosphere/wind-east-fps']=weatherFiltered.east/feet;
  commands['atmosphere/wind-north-fps']=weatherFiltered.north/feet;
  commands[thermalRollProperty]=wingLift.step(dt);
 }
 for(const [k,v] of Object.entries(commands))set(k,v);
 if(!f.run())throw Error(`FDM stopped at ${t}`);
 const soaring=soaringPilot?.step();
 let entrySample;
 if(wingLift){
  position.x+=get('velocities/v-east-fps')*feet*dt;
  position.y=get('position/h-sl-ft')*feet-(field?bjorliElevation:0);
  position.z-=get('velocities/v-north-fps')*feet*dt;
  const te=vario?.update({altitudeM:position.y,tasMps:get('velocities/vt-fps')*feet,dt});
  entrySample={airUp:weatherFiltered.up,bank:get('attitude/phi-deg'),rollRate:get('velocities/p-rad_sec')*180/Math.PI,
   rollMoment:get('aero/moment/Roll_thermal_gradient')};
  if(field)Object.assign(entrySample,{thermal:weatherTarget.thermal,shear:weatherTarget.convectiveShear,gust:weatherTarget.convectiveGust,load:get('accelerations/Nz'),vario:te.electronic});
 }
 if(i%Math.round((scenario.samplePeriod||1)/dt)===0)samples.push({t,...soaring,...entrySample,speed:get('velocities/vc-kts'),tas:get('velocities/vtrue-kts'),pitch:get('attitude/theta-deg'),alpha:get('aero/alpha-deg'),vs:get('velocities/h-dot-fps'),q:get('velocities/q-rad_sec'),elevator:get('fcs/elevator-pos-rad'),massKg:get('inertia/weight-lbs')/2.20462262185,altitude:get('position/h-sl-ft'),drag:get('forces/fbx-aero-lbs'),cgX:get('inertia/cg-x-in')});
}
console.log(JSON.stringify({neutral,launchSolution,stallAt,samples},null,2));f.destroy();
