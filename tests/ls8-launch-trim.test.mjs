import test from 'node:test';import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {applyLs8LaunchTrim} from '../src/aircraft/ls8/ls8-launch-trim.js';
test('LS8 initialization uses calibrated airspeed and sets controls before runIc',()=>{
 const props={};applyLs8LaunchTrim((k,v)=>props[k]=v);
 assert.equal(props['ic/vc-kts'],46.8);assert.equal(props['fcs/elevator-cmd-norm'],-.42);
 assert.equal(props['fcs/pitch-trim-cmd-norm'],0);
});
test('actual LS8 WASM stays close to equilibrium for two minutes hands-off in calm air',()=>{
 const run=balanced=>JSON.parse(execFileSync(process.execPath,['scripts/check-ls8-pitch.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,FDM_ALTITUDE:'4913',FDM_BALANCED:balanced?'1':'',FDM_VERBOSE:'',FDM_TRIM:''},encoding:'utf8'})).samples;
 const range=(s,key)=>Math.max(...s.map(x=>x[key]))-Math.min(...s.map(x=>x[key]));
 const old=run(false),fixed=run(true);
 assert.ok(range(old,'pitch')>5);
 assert.ok(range(fixed,'pitch')<1,JSON.stringify(fixed));
 assert.ok(range(fixed,'speed')<1);
 assert.ok(fixed.every(x=>x.vs<0&&Math.abs(x.q)<.02));
});
