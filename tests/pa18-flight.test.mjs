import {FlightPart} from '../src/aircraft/flight-part.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {PA18,bindPa18Animations} from '../src/aircraft/powered/pa18-aircraft.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';

test('PA18: trim, sustained flight, throttle, fuel, flaps and controls run in WASM',async()=>{
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  for(const name of PA18.fdmFiles)f.writeDataFile(`aircraft/pa18/${name}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/pa18/${name}`,import.meta.url),'utf8'));
  f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:PA18.enginePath,systemsPath:PA18.systemsPath});f.setDt(1/120);assert(f.loadModel('pa18'));
  const set=(p,v)=>f.setPropertyValue(p,v),get=p=>f.getPropertyValue(p);
  for(const [p,v] of PA18.fdmInitProperties)set(p,v);
  for(const [p,v] of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vt-kts':75,'ic/alpha-deg':3,'ic/gamma-deg':0,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'fcs/throttle-cmd-norm':.65,'fcs/mixture-cmd-norm':1}))set(p,v);
  f.runIc();set('propulsion/set-running',-1);f.doTrim(1);
  const speed=get('velocities/vc-kts'),alt=get('position/h-sl-ft'),fuel=get('propulsion/tank/contents-lbs');
  const run=seconds=>{for(let i=0;i<seconds*120;i++){assert(f.run());assert(Number.isFinite(get('position/h-sl-ft')));}};
  run(30);assert(Math.abs(get('velocities/vc-kts')-speed)<1);assert(Math.abs(get('position/h-sl-ft')-alt)<5);
  assert(get('propulsion/engine/engine-rpm')>1000);assert(get('propulsion/tank/contents-lbs')<fuel);
  set('fcs/throttle-cmd-norm',0);run(3);const idleThrust=get('propulsion/engine/thrust-lbs');
  set('fcs/throttle-cmd-norm',1);run(3);assert(get('propulsion/engine/thrust-lbs')>idleThrust+30);
  set('fcs/flap-cmd-norm',1);run(2);assert(Math.abs(get('fcs/flap-pos-deg')-50)<.1);
  set('fcs/elevator-cmd-norm',.3);set('fcs/aileron-cmd-norm',.3);set('fcs/rudder-cmd-norm',.3);run(.1);
  assert(get('fcs/elevator-pos-rad')>0);assert(get('fcs/left-aileron-pos-rad')>0);assert(get('fcs/rudder-pos-rad')>0);
 }finally{f.destroy();}
});
test('exported Cub contains propeller, instruments, flap and aileron animation definitions',()=>{
 const b=readFileSync(new URL('../public/models/pa18/pa18-bush-preview.glb',import.meta.url));
 const gltf=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
 const all=gltf.nodes.flatMap(n=>JSON.parse(n.extras?.flightlineAnimations||'[]'));
 for(const p of ['engines/active-engine/rpm','surface-positions/left-aileron-pos-norm','surface-positions/flap-pos-norm','instrumentation/airspeed-indicator/indicated-speed-kt','instrumentation/attitude-indicator/indicated-pitch-deg'])assert(all.some(a=>a.property===p),p);
});
test('runtime animation follows FDM values, retaining authored pivots',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const owner=new FlightPart(scene,'Panel'),needle=new FlightPart(scene,'Needle',{});needle.userData.sourceName='needle';needle.position.set(2,0,0);owner.attach(needle);
 owner.userData.flightlineAnimations=JSON.stringify([{names:['needle'],property:'instrumentation/airspeed-indicator/indicated-speed-kt',center:[1,0,0],axis:[0,0,1],factor:1,offset:0,table:[[0,0],[100,90]]}]);
 const update=bindPa18Animations(owner);update(p=>p==='velocities/vc-kts'?100:0,1/120);owner.updateMatrixWorld(true);
 const position=needle.node.getAbsolutePosition();assert(Vector3.Distance(position,new Vector3(1,1,0))<1e-6);engine.dispose();
});
