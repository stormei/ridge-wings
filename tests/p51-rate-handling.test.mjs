import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {P51} from '../src/aircraft/powered/p51-aircraft.js';
import {captureP51Neutral,p51Command,createP51HandlingController,p51PilotDemand} from '../src/aircraft/powered/p51-controls.js';

async function flight(){
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 for(const n of P51.fdmFiles)f.writeDataFile(`aircraft/p51d/${n}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/p51d/${n}`,import.meta.url),'utf8'));
 f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:P51.enginePath,systemsPath:P51.systemsPath});f.setDt(1/120);assert(f.loadModel('p51d'));
 const set=(p,v)=>f.setPropertyValue(p,v),get=p=>f.getPropertyValue(p);
 for(const[p,v]of P51.fdmInitProperties)set(p,v);
 for(const[p,v]of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vt-kts':220,'ic/alpha-deg':2,'ic/gamma-deg':0,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'gear/gear-cmd-norm':0,'fcs/throttle-cmd-norm':.65,'fcs/mixture-cmd-norm':1}))set(p,v);
 f.runIc();set('propulsion/set-running',-1);f.doTrim(1);
 const neutral=captureP51Neutral(get),elevator=get('fcs/elevator-cmd-norm'),handling=createP51HandlingController();
 const filtered={elevator:0,aileron:0,rudder:0};
 const step=(pilot={elevator:0,aileron:0,rudder:0})=>{
  const demand=p51PilotDemand({elevator:0,aileron:0,rudder:0},pilot);
  for(const axis of ['elevator','aileron','rudder']){const step=(axis==='rudder'?1:8)/120;filtered[axis]+=Math.max(-step,Math.min(step,demand[axis]-filtered[axis]));}
  const output=handling.update(filtered,{pitchRate:get('velocities/q-rad_sec'),rollRate:get('velocities/p-rad_sec'),speedKts:get('velocities/vc-kts')},1/120);
  set('fcs/elevator-cmd-norm',p51Command(output.elevator,elevator));set('fcs/aileron-cmd-norm',p51Command(output.aileron,neutral.aileron));set('fcs/rudder-cmd-norm',p51Command(filtered.rudder,neutral.rudder));assert(f.run());
 };
 return {f,set,get,step};
}

test('rate handling produces proportional pitch and roll and stops rotation after release',async()=>{
 for(const axis of ['elevator','aileron'])for(const amount of [.25,.5,1])for(const direction of [-1,1]){
  const {f,get,step}=await flight();
  try{
   let peak=0,maxG=0;
   for(let i=0;i<6*120;i++){
    step({elevator:0,aileron:0,rudder:0,[axis]:i<120?amount*direction:0});
    const rate=get(axis==='elevator'?'velocities/q-rad_sec':'velocities/p-rad_sec');
    if(i<120)peak=Math.max(peak,Math.abs(rate)*180/Math.PI);
    maxG=Math.max(maxG,Math.abs(get('accelerations/Nz')));
   }
   const finalRate=Math.abs(get(axis==='elevator'?'velocities/q-rad_sec':'velocities/p-rad_sec'))*180/Math.PI;
   console.log('Rate handling',{axis,amount,direction,peak,finalRate,maxG});
   assert(peak>(axis==='elevator'?2:10)*amount);assert(peak<(axis==='elevator'?12:45));assert(finalRate<1);assert(maxG<3);
  }finally{f.destroy();}
 }
});

test('rate handling stays balanced under low/high power and neutral stick',async()=>{
 for(const power of [.3,1]){
  const {f,set,get,step}=await flight();
  try{
   set('fcs/throttle-cmd-norm',power);
   for(let i=0;i<20*120;i++)step();
   console.log('Neutral power',{power,bank:get('attitude/phi-deg'),pitch:get('attitude/theta-deg'),roll:get('velocities/p-rad_sec')});
   assert(Math.abs(get('attitude/phi-deg'))<5);assert(Math.abs(get('velocities/p-rad_sec'))<.02);assert(Math.abs(get('velocities/q-rad_sec'))<.02);
  }finally{f.destroy();}
 }
});
