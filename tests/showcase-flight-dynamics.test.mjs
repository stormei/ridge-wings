import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {SHOWCASE_LS8_FILES,ShowcaseFlightDynamics} from '../src/showcase/showcase-flight-dynamics.js';
test('showcase turbulence flies the installed LS8 through JSBSim and survives seeks',async()=>{
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  for(const name of SHOWCASE_LS8_FILES)f.writeDataFile(`aircraft/ls8/${name}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/ls8/${name}`,import.meta.url),'utf8'));
  f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});f.setDt(1/120);assert.ok(f.loadModel('ls8'));
  const flight=new ShowcaseFlightDynamics(f);flight.reset({heading:1,altitude:3000});const samples=[];
  for(let t=.1;t<=24;t+=.1){const s=flight.advance(t);samples.push(s);assert.ok(Object.values(s).every(Number.isFinite));}
  const bounds=k=>[Math.min(...samples.map(s=>s[k])),Math.max(...samples.map(s=>s[k]))];
  console.log('Showcase JSBSim ranges',Object.fromEntries(['load','speed','pitch','bank','y'].map(k=>[k,bounds(k)])));
  assert.ok(bounds('speed')[0]>18&&bounds('speed')[1]<40);
  assert.ok(bounds('bank').every(v=>Math.abs(v)<.5));assert.ok(bounds('pitch').every(v=>Math.abs(v)<.35));
  assert.ok(bounds('load')[1]-bounds('load')[0]>.3);assert.ok(Math.hypot(samples.at(-1).x,samples.at(-1).z)>400);
  const paused=flight.advance(24);assert.deepEqual(flight.advance(24),paused);
  flight.reset({heading:1,altitude:3000});const replay=flight.advance(24);
  assert.ok(Math.abs(replay.x-paused.x)<.1&&Math.abs(replay.y-paused.y)<.1);
  flight.reset({heading:1.92,altitude:3650,cloudTurn:true});
  const turning=[];
  for(let t=.1;t<=28;t+=.1){const s=flight.advance(t);turning.push(s);assert.ok(Object.values(s).every(Number.isFinite));assert.ok(Math.abs(s.bank)<.6);assert.ok(s.speed>18&&s.speed<45);}
  assert.ok(turning.at(-1).heading<1.92-.2,'JSBSim turns in response to control inputs');
  assert.ok(Math.min(...turning.map(s=>s.bank))<-.1,'visible aerodynamic bank');
  const settled=turning.slice(0,59);
  assert.ok(settled.every(s=>Math.abs(s.bank)<.01),'wings level for the first six seconds');
  const pitchSpan=Math.max(...settled.map(s=>s.pitch))-Math.min(...settled.map(s=>s.pitch));
  assert.ok(pitchSpan<.02,`trimmed opening pitch variation ${pitchSpan}`);
  console.log('Cloud shot stability',{pitchSpan,bankMin:Math.min(...turning.map(s=>s.bank)),loadMin:Math.min(...turning.map(s=>s.load)),loadMax:Math.max(...turning.map(s=>s.load))});
  flight.reset({heading:Math.PI/2,altitude:2550*.3048,cloudTurn:true,turnDirection:1,turnEnd:24,maxTime:180});
  const fjord=[];for(let t=.1;t<=65;t+=.1){const s=flight.advance(t);fjord.push(s);assert.ok(Object.values(s).every(Number.isFinite));assert.ok(Math.abs(s.bank)<.4);assert.ok(s.speed>18&&s.speed<45);}
  assert.ok(fjord.slice(0,59).every(s=>Math.abs(s.bank)<.01),'Molde starts wings level');
  assert.ok(Math.max(...fjord.map(s=>s.bank))>.15,'right bank is aerodynamic');
  assert.ok(fjord.at(-1).heading>Math.PI/2+.5,'turns right');
  assert.ok(Math.abs(fjord.at(-1).bank)<.04,'rolls out after panorama turn');
  assert.ok(Math.hypot(fjord.at(-1).x-fjord[450].x,fjord.at(-1).z-fjord[450].z)>300,'keeps flying past 40 seconds');
 }finally{f.destroy();}
});
