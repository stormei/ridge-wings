import test from 'node:test';
import assert from 'node:assert/strict';
import {runScenario,scenarios,mean,range,summarize} from '../scripts/ls8-flight-suite.mjs';

test('LS8 trim directions and airbrake response use the actual WASM model',()=>{
 const base=runScenario(scenarios.neutral),up=runScenario(scenarios.noseUpTrim),down=runScenario(scenarios.noseDownTrim),brakes=runScenario(scenarios.airbrakes);
 const late=s=>s.filter(x=>x.t>=90),deployed=s=>s.filter(x=>x.t>=40&&x.t<80);
 assert.ok(mean(late(up),'speed')<mean(late(base),'speed'));
 assert.ok(mean(late(down),'speed')>mean(late(base),'speed'));
 assert.ok(mean(deployed(brakes),'vs')<mean(deployed(base),'vs')-2);
 for(const samples of [base,up,down,brakes])assert.ok(samples.every(s=>Object.values(s).every(Number.isFinite)));
});
test('LS8 wing and tail ballast reach the intended masses and affect CG',()=>{
 const base=runScenario({duration:2}),wing=runScenario({...scenarios.wingBallast,duration:2}),tail=runScenario({...scenarios.wingAndTailBallast,duration:2});
 assert.ok(Math.abs(wing.at(-1).massKg-base.at(-1).massKg-150)<.01);
 assert.ok(Math.abs(tail.at(-1).massKg-wing.at(-1).massKg-5)<.01);
 assert.ok(tail.at(-1).cgX>wing.at(-1).cgX);
});
test('balanced LS8 launch converges across fixed simulation steps',()=>{
 const a=runScenario(scenarios.timestep60),b=runScenario(scenarios.timestep240);
 assert.ok(Math.abs(mean(a,'speed')-mean(b,'speed'))<.1);
 assert.ok(range(a,'pitch')<1&&range(b,'pitch')<1);
});

test('hands-off disturbances decay at 60, 120 and 240 Hz and with ballast',()=>{
 for(const name of ['pitchRelease','pitchRelease60','pitchRelease240','loadedPitchRelease','fasterRelease']){
  const result=summarize(runScenario(scenarios[name]));
  assert.ok(result.latePitchRangeDeg<result.earlyPitchRangeDeg*.4,`${name}: ${JSON.stringify(result)}`);
 }
});

test('actual model equilibrium solver balances dry and loaded launches',()=>{
 for(const name of ['neutral','wingBallast','wingAndTailBallast']){
  const samples=runScenario(scenarios[name]);
  assert.ok(range(samples,'pitch')<.1,name);
  assert.ok(range(samples,'speed')<.1,name);
 }
});
