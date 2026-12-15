import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export const range=(samples,key)=>Math.max(...samples.map(s=>s[key]))-Math.min(...samples.map(s=>s[key]));
export const mean=(samples,key)=>samples.reduce((n,s)=>n+s[key],0)/samples.length;
const event=(start,end,properties)=>({start,end,properties});
const water=(wing,tail=0)=>Object.fromEntries([40/190,55/190,55/190,40/190,0].map((f,i)=>[`inertia/pointmass-weight-lbs[${i+5}]`,(i===4?tail:wing*f)*2.20462262185]));
export const scenarios={
 neutral:{solveLaunch:true},
 pitchRelease:{duration:240,events:[event(10,12,{'fcs/elevator-cmd-norm':-.50})]},
 fasterRelease:{duration:240,initial:{'ic/vc-kts':55}},
 noseUpTrim:{events:[event(10,120,{'fcs/pitch-trim-cmd-norm':-.15})]},
 noseDownTrim:{events:[event(10,120,{'fcs/pitch-trim-cmd-norm':.15})]},
 airbrakes:{events:[event(10,90,{'fcs/speedbrake-cmd-norm':1})]},
 wingBallast:{solveLaunch:true,initial:water(150)},
 wingAndTailBallast:{solveLaunch:true,initial:water(150,5)},
 loadedPitchRelease:{solveLaunch:true,initial:water(150,5),duration:240,events:[event(10,12,{'fcs/elevator-cmd-norm':-.50})]},
 stallRecovery:{duration:300,samplePeriod:.1,stall:true},
 pitchRelease60:{duration:240,dt:1/60,events:[event(10,12,{'fcs/elevator-cmd-norm':-.50})]},
 pitchRelease240:{duration:240,dt:1/240,events:[event(10,12,{'fcs/elevator-cmd-norm':-.50})]},
 timestep60:{dt:1/60},
 timestep240:{dt:1/240},
};
export function runScenario(config){
 return JSON.parse(execFileSync(process.execPath,['scripts/check-ls8-pitch.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,FDM_ALTITUDE:'4913',FDM_BALANCED:'1',FDM_VERBOSE:'',FDM_TRIM:'',FDM_ALPHA:'',FDM_CAS:'',FDM_GAMMA:'',FDM_SCENARIO:JSON.stringify(config)},encoding:'utf8',maxBuffer:8*1024*1024})).samples;
}
export function summarize(s){
 const late=s.filter(x=>x.t>=s.at(-1).t-29),early=s.filter(x=>x.t>=15&&x.t<75);
 return {massKg:s.at(-1).massKg,lateCasKts:mean(late,'speed'),lateSinkMps:-mean(late,'vs')*.3048,pitchRangeDeg:range(s,'pitch'),earlyPitchRangeDeg:range(early,'pitch'),latePitchRangeDeg:range(late,'pitch'),maxAlphaDeg:Math.max(...s.map(x=>x.alpha)),minCasKts:Math.min(...s.map(x=>x.speed)),cgXIn:s.at(-1).cgX};
}
export function assess(results){
 const growth=results.pitchRelease.latePitchRangeDeg/results.pitchRelease.earlyPitchRangeDeg;
 return {
  balancedLaunch:results.neutral.pitchRangeDeg<1,
  disturbanceSettles:growth<1,
  trimDirection:results.noseUpTrim.lateCasKts<results.neutral.lateCasKts&&results.noseDownTrim.lateCasKts>results.neutral.lateCasKts,
  ballastMass:Math.abs(results.wingBallast.massKg-results.neutral.massKg-150)<.01,
  loadedLaunch:results.wingBallast.pitchRangeDeg<1&&results.wingAndTailBallast.pitchRangeDeg<1,
  loadedDisturbanceSettles:results.loadedPitchRelease.latePitchRangeDeg<results.loadedPitchRelease.earlyPitchRangeDeg,
  fasterReleaseSettles:results.fasterRelease.latePitchRangeDeg<results.fasterRelease.earlyPitchRangeDeg,
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const results={};for(const [name,config] of Object.entries(scenarios))results[name]=summarize(runScenario(config));
 const checks=assess(results);
 console.log(JSON.stringify({checks,results,limitations:'Engineering checks, not aircraft certification. Stall scenario is not a level-flight stall-speed measurement. Loaded launches solve equilibrium at neutral elevator.'},null,2));
 if(process.argv.includes('--check')&&Object.values(checks).includes(false))process.exitCode=1;
}
