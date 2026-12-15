import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {P51,p51Property,bindP51Animations} from '../src/aircraft/powered/p51-aircraft.js';
import * as THREE from 'three';
import {captureP51Neutral,p51Command,p51ControlTargets} from '../src/aircraft/powered/p51-controls.js';

test('adapted FlightGear Mustang trims, sustains powered flight, and operates controls in WASM',async()=>{
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  for(const name of P51.fdmFiles)f.writeDataFile(`aircraft/p51d/${name}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/p51d/${name}`,import.meta.url),'utf8'));
  f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:P51.enginePath,systemsPath:P51.systemsPath});f.setDt(1/120);assert(f.loadModel('p51d'));
  const set=(p,v)=>f.setPropertyValue(p,v),get=p=>f.getPropertyValue(p);
  for(const [p,v] of P51.fdmInitProperties)set(p,v);
  for(const [p,v] of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vt-kts':220,'ic/alpha-deg':2,'ic/gamma-deg':0,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'gear/gear-cmd-norm':0,'fcs/throttle-cmd-norm':.65,'fcs/mixture-cmd-norm':1}))set(p,v);
  f.runIc();set('propulsion/set-running',-1);f.doTrim(1);
  const neutral=captureP51Neutral(get),elevator=get('fcs/elevator-cmd-norm'),power=get('fcs/throttle-cmd-norm');
  const speed=get('velocities/vc-kts'),alt=get('position/h-sl-ft'),fuel=get('propulsion/tank/contents-lbs');
  const run=seconds=>{for(let i=0;i<seconds*120;i++){assert(f.run());assert(Number.isFinite(get('position/h-sl-ft')));}};
  console.log('Mustang trim', {speed,alt,rpm:get('propulsion/engine/engine-rpm'),power:get('fcs/throttle-cmd-norm'),alpha:get('aero/alpha-deg')});
  // Reproduce gameplay's per-frame control writes, not just unattended FDM.
  const heading=get('attitude/psi-deg');
  for(let i=0;i<60*120;i++){
   set('fcs/elevator-cmd-norm',elevator);set('fcs/aileron-cmd-norm',p51Command(0,neutral.aileron));set('fcs/rudder-cmd-norm',p51Command(0,neutral.rudder));set('fcs/throttle-cmd-norm',power);set('fcs/mixture-cmd-norm[0]',1);assert(f.run());
  }
  console.log('Mustang sustained', {speed:get('velocities/vc-kts'),alt:get('position/h-sl-ft'),bank:get('attitude/phi-deg'),heading:get('attitude/psi-deg'),rpm:get('propulsion/engine/engine-rpm'),thrust:get('propulsion/engine/thrust-lbs')});
  assert(Math.abs(get('attitude/phi-deg'))<.5,'neutral stick must preserve wings-level trim');
  assert(Math.abs(((get('attitude/psi-deg')-heading+540)%360)-180)<.5,'no persistent launch turn');
  assert(Math.abs(get('velocities/vc-kts')-speed)<3);assert(Math.abs(get('position/h-sl-ft')-alt)<30);
  assert(get('propulsion/engine/engine-rpm')>1500);assert(get('propulsion/tank/contents-lbs')<fuel);
  const zero={elevator:0,aileron:0,rudder:0};
  let stick=0,maxLoad=0,maxPitch=0;
  for(let i=0;i<6*120;i++){
   const target=i<120?p51ControlTargets({...zero,elevator:-1},zero,get('velocities/vc-kts')).elevator:0;
   stick+=Math.max(-.6/120,Math.min(.6/120,target-stick));
   set('fcs/elevator-cmd-norm',p51Command(stick,elevator));assert(f.run());
   maxLoad=Math.max(maxLoad,Math.abs(get('accelerations/Nz')));
   maxPitch=Math.max(maxPitch,Math.abs(get('attitude/theta-deg')));
  }
  console.log('Mustang keyboard pull/release',{maxLoad,maxPitch});
  assert(maxLoad<3,'brief keyboard pull must not produce excessive G');
  assert(maxPitch<15,'brief keyboard pull must remain controllable');
  set('fcs/throttle-cmd-norm',0);run(3);const idle=get('propulsion/engine/thrust-lbs');
  set('fcs/throttle-cmd-norm',.95);run(3);assert(get('propulsion/engine/thrust-lbs')>idle+100);
  set('fcs/flap-cmd-norm',1);set('gear/gear-cmd-norm',1);run(20);
  assert(get('fcs/flap-pos-norm')>.98);assert(get('gear/gear-pos-norm')>.98);
  set('fcs/elevator-cmd-norm',.2);set('fcs/aileron-cmd-norm',.2);set('fcs/rudder-cmd-norm',.2);run(.2);
  for(const p of ['fcs/elevator-pos-rad','fcs/left-aileron-pos-rad','fcs/rudder-pos-rad'])assert(Math.abs(get(p))>.01,p);
 }finally{f.destroy();}
});

test('Mustang controls use progressive, airspeed-aware joystick authority',()=>{
 const zero={elevator:0,aileron:0,rudder:0};
 assert.equal(p51ControlTargets({...zero,elevator:1},zero,200).elevator,.14);
 assert.equal(p51ControlTargets(zero,{...zero,elevator:1},200).elevator,.3);
 assert(p51ControlTargets(zero,{...zero,elevator:.2},200).elevator>.04);
 assert.equal(p51Command(0,-.04),-.04);
 assert.equal(p51Command(1,-.04),1);assert.equal(p51Command(-1,-.04),-1);
 assert(p51ControlTargets(zero,{...zero,elevator:1},300).elevator<p51ControlTargets(zero,{...zero,elevator:1},125).elevator);
});

test('original P-51 cockpit and exterior survive conversion; needles animate without rotating bezels',()=>{
 const bytes=readFileSync(new URL('../public/models/p51d/p51d.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 const nodes=gltf.nodes.map(n=>{
  const o=n.mesh===undefined?new THREE.Group():new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());
  o.name=n.name||'';o.userData=n.extras||{};
  if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);
  return o;
 });
 gltf.nodes.forEach((n,i)=>(n.children||[]).forEach(child=>nodes[i].add(nodes[child])));
 const root=new THREE.Group();for(const index of gltf.scenes[gltf.scene||0].nodes)root.add(nodes[index]);
 const find=name=>nodes.find(o=>o.userData.sourceFile==='Models/Instruments/ASI/p51d-jw-asi.ac'&&o.userData.sourceName===name);
 const bezel=find('bezel'),needle=find('needle');assert(bezel&&needle);
 assert(nodes.some(o=>o.name==='COCKPIT_CAMERA'));assert(nodes.some(o=>o.userData.glass));assert(nodes.filter(o=>o.isMesh).length>450);
 const update=bindP51Animations(root);root.updateMatrixWorld(true);
 const original=bezel.getWorldQuaternion(new THREE.Quaternion());
 update(p=>p==='velocities/vc-kts'?0:0,.01);root.updateMatrixWorld(true);const first=needle.getWorldQuaternion(new THREE.Quaternion());
 update(p=>p==='velocities/vc-kts'?200:0,.01);root.updateMatrixWorld(true);
 assert(first.angleTo(needle.getWorldQuaternion(new THREE.Quaternion()))>.5);
 assert(original.angleTo(bezel.getWorldQuaternion(new THREE.Quaternion()))<1e-6);
});

test('P-51 visual properties map to real FDM values',()=>{
 const get=p=>({'velocities/vc-kts':200,'propulsion/engine/engine-rpm':2700,'propulsion/engine/propeller-rpm':1293,'gear/gear-pos-norm':.5,'propulsion/engine/oil-temperature-degF':212}[p]??0);
 assert.equal(p51Property('engines/engine/rpm',get),2700);
 assert.equal(p51Property('engines/engine[6]/rpm',get),1293);
 assert.equal(p51Property('/instrumentation/airspeed-indicator/indicated-speed-kt',get),200);
 assert.equal(p51Property('gear/gear[0]/position-norm',get),.5);
 assert.equal(p51Property('instrumentation/airspeed-indicator/ias-mph',get),200*1.15077945);
 assert.equal(p51Property('fdm/jsbsim/systems/engine/oil-temp-degC',get),100);
});
