import test from 'node:test';
import assert from 'node:assert/strict';
import {solveLs8LaunchTrim,LS8_LAUNCH_TRIM} from '../src/aircraft/ls8/ls8-launch-trim.js';
test('failed launch solver restores finite fallback initial conditions',()=>{
 const props={};const result=solveLs8LaunchTrim({set:(k,v)=>props[k]=v,get:()=>NaN,runIc:()=>{}});
 assert.equal(result.converged,false);
 assert.equal(props['ic/vc-kts'],LS8_LAUNCH_TRIM.casKts);
 assert.equal(props['ic/alpha-deg'],LS8_LAUNCH_TRIM.alphaDeg);
 assert.equal(props['ic/gamma-deg'],LS8_LAUNCH_TRIM.gammaDeg);
});
