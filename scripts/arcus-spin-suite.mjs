import {buildArcusFdm} from '../scripts/build-arcus-fdm.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
async function setup({cgShiftM=0}={}){const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});f.writeDataFile('aircraft/arcus/arcus.xml',buildArcusFdm({cgMm:170+cgShiftM*1000}));f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});f.setDt(1/120);assert(f.loadModel('arcus'));const set=(k,v)=>f.setPropertyValue(k,v),get=k=>f.getPropertyValue(k);for(const[k,v]of Object.entries({'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vc-kts':58,'ic/alpha-deg':4.5,'ic/gamma-deg':-1.6,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'gear/gear-cmd-norm':1}))set(k,v);f.runIc();const trim=solveArcusTrim({set,get,runIc:()=>f.runIc()});assert(trim.converged);const run=t=>{for(let i=0;i<t*120;i++){assert(f.run());assert(Number.isFinite(get('position/h-sl-ft')));}};return {f,set,get,run,trim};}


export async function runArcusSpinSuite(){
 const cases=[];
 for(const cgMm of [50,170,290])for(const direction of [-1,1])for(const flap of [0,2/3]){
  const {f,set,get,run}=await setup({cgShiftM:(cgMm-170)/1000});try{
   const dt=1/120;set('fcs/flap-cmd-norm',flap);set('fcs/elevator-cmd-norm',-1);set('fcs/rudder-cmd-norm',direction);
   let peakYaw=0,stallSeconds=0,maxAlpha=-180;
   for(let i=0;i<12*120;i++){run(dt);const alpha=get('aero/alpha-deg'),r=get('velocities/r-rad_sec');peakYaw=Math.max(peakYaw,Math.abs(r));maxAlpha=Math.max(maxAlpha,alpha);if(alpha>14&&Math.abs(r)>.3)stallSeconds+=dt;}
   const entryAlpha=get('aero/alpha-deg'),entryYaw=get('velocities/r-rad_sec'),startHeight=get('position/h-sl-ft');
   let recoverySeconds=0,turns=0,settled=0,minHeight=startHeight;
   const rotationSign=Math.sign(entryYaw)||-direction;
   set('fcs/elevator-cmd-norm',0);set('fcs/aileron-cmd-norm',0);
   for(let i=0;i<10*120;i++){
    // Scripted test pilot. Stop counter-rudder once original yaw is arrested.
    set('fcs/rudder-cmd-norm',get('velocities/r-rad_sec')*rotationSign>.02?rotationSign:0);
    run(dt);recoverySeconds+=dt;
    const phi=get('attitude/phi-rad'),theta=get('attitude/theta-rad');
    const verticalRate=-Math.sin(theta)*get('velocities/p-rad_sec')+Math.sin(phi)*Math.cos(theta)*get('velocities/q-rad_sec')+Math.cos(phi)*Math.cos(theta)*get('velocities/r-rad_sec');
    turns+=Math.abs(verticalRate)*dt/(2*Math.PI);minHeight=Math.min(minHeight,get('position/h-sl-ft'));
    if(Math.abs(get('aero/alpha-deg'))<12&&Math.abs(get('velocities/r-rad_sec'))<.15)settled+=dt;else settled=0;
    if(settled>=.5)break;
   }
   cases.push({cgMm,direction,flap,peakYawDegSec:peakYaw*180/Math.PI,maxAlphaDeg:maxAlpha,stallSeconds,entryAlphaDeg:entryAlpha,entryYawDegSec:entryYaw*180/Math.PI,recovered:settled>=.5,recoverySeconds,recoveryTurns:turns,heightLossToArrestM:(startHeight-minHeight)*.3048});
  }finally{f.destroy();}
 }
 return {estimated:true,massKg:610,definition:'Recovery = |alpha| < 12 deg and |body yaw rate| < 0.15 rad/s for 0.5 sec; not level-flight recovery',cases};
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
 const report=await runArcusSpinSuite();fs.writeFileSync(new URL('../reports/arcus-spin-handling.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
