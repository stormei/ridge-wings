import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {P51} from '../src/aircraft/powered/p51-aircraft.js';
import {captureP51Neutral,p51Command,p51ControlTargets,createP51RollCompensation} from '../src/aircraft/powered/p51-controls.js';
import {axisInput} from '../src/flight/input-settings.js';

async function flight(speed){
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 for(const n of P51.fdmFiles)f.writeDataFile(`aircraft/p51d/${n}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/p51d/${n}`,import.meta.url),'utf8'));
 f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:P51.enginePath,systemsPath:P51.systemsPath});f.setDt(1/120);assert(f.loadModel('p51d'));
 const set=(p,v)=>f.setPropertyValue(p,v),get=p=>f.getPropertyValue(p);
 for(const[p,v]of P51.fdmInitProperties)set(p,v);
 for(const[p,v]of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vt-kts':speed,'ic/alpha-deg':2,'ic/gamma-deg':0,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'gear/gear-cmd-norm':0,'fcs/throttle-cmd-norm':.65,'fcs/mixture-cmd-norm':1}))set(p,v);
 f.runIc();set('propulsion/set-running',-1);f.doTrim(1);
 const neutral=captureP51Neutral(get),elevator=get('fcs/elevator-cmd-norm');
 return {f,set,get,neutral,elevator};
}

test('controller pitch pulses remain bounded and release settles angular rate',async()=>{
 for(const amount of [.25,.5,1])for(const direction of [-1,1]){
  const speed=220;
  const {f,set,get,neutral,elevator}=await flight(speed);
  try{
   let input=0,maxG=0,maxPitch=0;
   for(let i=0;i<8*120;i++){
    const target=p51ControlTargets({elevator:0,aileron:0,rudder:0},{elevator:i<120?direction*amount:0,aileron:0,rudder:0},get('velocities/vc-kts')).elevator;
    input+=Math.max(-1.2/120,Math.min(1.2/120,target-input));
    set('fcs/elevator-cmd-norm',p51Command(input,elevator));set('fcs/aileron-cmd-norm',neutral.aileron);set('fcs/rudder-cmd-norm',neutral.rudder);assert(f.run());
    maxG=Math.max(maxG,Math.abs(get('accelerations/Nz')));maxPitch=Math.max(maxPitch,Math.abs(get('attitude/theta-deg')));
   }
   console.log('Controller pitch',{speed,amount,direction,maxG,maxPitch,releaseRate:get('velocities/q-rad_sec')});
   assert(maxG<3.5);assert(maxPitch<20);assert(Math.abs(get('velocities/q-rad_sec'))<.08);
   if(direction===-1&&amount===.25)assert(maxG>1.15,'quarter stick must produce a perceptible pitch response');
  }finally{f.destroy();}
 }
});

test('controller roll release does not leave a continuing roll input',async()=>{
 for(const direction of [-1,1]){
  const {f,set,get,neutral,elevator}=await flight(220);
  try{
   let input=0;
   const compensation=createP51RollCompensation();
   for(let i=0;i<5*120;i++){
    const target=p51ControlTargets({elevator:0,aileron:0,rudder:0},{elevator:0,aileron:i<60?direction:0,rudder:0},get('velocities/vc-kts')).aileron;
    input+=Math.max(-1.4/120,Math.min(1.4/120,target-input));
    set('fcs/aileron-cmd-norm',p51Command(compensation.update(input,get('velocities/p-rad_sec'),1/120),neutral.aileron));set('fcs/rudder-cmd-norm',neutral.rudder);set('fcs/elevator-cmd-norm',elevator);assert(f.run());
   }
   console.log('Controller roll',{direction,bank:get('attitude/phi-deg'),releaseRate:get('velocities/p-rad_sec')});
   assert(Math.abs(get('attitude/phi-deg'))<70);assert(Math.abs(get('attitude/phi-deg'))>8,'assistance must preserve a deliberate bank');assert(Math.abs(get('velocities/p-rad_sec'))<.1);
  }finally{f.destroy();}
 }
});

test('P-51 controller input applies dead zone once and does not square the stick before the aircraft curve',()=>{
 assert.equal(axisInput({axes:[.54]},{index:0,invert:false},.08,1),.5);
 assert.equal(axisInput({axes:[.04]},{index:0,invert:false},.08,1),0);
});

test('automatic roll compensation handles power changes without a wings-level lock',async()=>{
 for(const power of [.3,1]){
  const {f,set,get,neutral}=await flight(220);
  try{
   const compensation=createP51RollCompensation();
   set('fcs/throttle-cmd-norm',power);
   for(let i=0;i<20*120;i++){set('fcs/aileron-cmd-norm',p51Command(compensation.update(0,get('velocities/p-rad_sec'),1/120),neutral.aileron));set('fcs/rudder-cmd-norm',neutral.rudder);f.run();}
   console.log('Power change',{power,bank:get('attitude/phi-deg'),roll:get('velocities/p-rad_sec'),speed:get('velocities/vc-kts')});
   assert(Math.abs(get('attitude/phi-deg'))<5);assert(Math.abs(get('velocities/p-rad_sec'))<.02);
  }finally{f.destroy();}
 }
});
