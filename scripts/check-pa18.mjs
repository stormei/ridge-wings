import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:true}});
for(const name of ['pa18.xml','pa18-aero.xml','pa18-controls.xml','pa18-engine.xml','pa18-prop.xml'])f.writeDataFile(`aircraft/pa18/${name}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/pa18/${name}`,import.meta.url),'utf8'));
f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'aircraft/pa18',systemsPath:'aircraft/pa18'});f.setDt(1/120);
if(!f.loadModel('pa18'))throw Error('PA18 load failed');
const set=(k,v)=>f.setPropertyValue(k,v),get=k=>f.getPropertyValue(k);
for(const [k,v] of Object.entries({'/sim/model/j3cub/pa-18':1,'/sim/model/pa-18/flaps':1,'ic/h-sl-ft':6000,'ic/terrain-elevation-ft':0,'ic/vt-kts':75,'ic/alpha-deg':3,'ic/gamma-deg':0,'ic/lat-gc-deg':62,'ic/long-gc-deg':8,'fcs/throttle-cmd-norm':.65,'fcs/mixture-cmd-norm':1}))set(k,v);
f.runIc();set('propulsion/set-running',-1);f.doTrim(1);
const trim=Object.fromEntries(['fcs/elevator-cmd-norm','fcs/pitch-trim-cmd-norm','fcs/throttle-cmd-norm','aero/alpha-deg','inertia/weight-lbs'].map(k=>[k,get(k)]));
const samples=[];for(let i=0;i<120*30;i++){if(!f.run())throw Error('stopped');if(i%1200===0)samples.push(Object.fromEntries(['velocities/vc-kts','attitude/theta-deg','propulsion/engine/engine-rpm','propulsion/engine/thrust-lbs','position/h-sl-ft'].map(k=>[k,get(k)])));}
console.log(JSON.stringify({trim,samples}));f.destroy();
