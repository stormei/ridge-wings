// Deterministic stress cases at the completed-ring boundary. The pressure
// sequence is prescribed identically across versions, independent of grants.
import assert from 'node:assert/strict';
import config from '../benchmarks/m5-pacing.json' with {type:'json'};
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {archivedBudget,replay} from './m5-trace-replay.mjs';

const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0'];
const traces=[];
for(const [name,blocks] of Object.entries(config.scenarios)){
 for(const [profile,costs] of Object.entries(config.profiles)){
  const frames=blocks.map((zooms,i)=>({
   cpuMs:costs[i%costs.length],arrivals:zooms.map(zoom=>({zoom,force:name==='departure'}))
  }));
  traces.push({name:name+'/'+profile,frames});
 }
}
// Interleave the scenarios and pressure profiles of each short case over one continuous run.
// Keep every ring idle for at least four turns before it can reappear.
const combined=Array.from({length:config.cycles},(_,i)=>traces[(i*7)%traces.length].frames).flat();
traces.push({name:'combined',frames:combined});

const summaries=[];
for(const revision of [...revisions,'candidate']){
 const scheduler=revision==='candidate'?createFlightFrameBudget:await archivedBudget(revision);
 const summary={};
 for(const {name,frames} of traces){
  const first=await replay(scheduler,frames);
  assert.deepEqual(first,await replay(scheduler,frames),revision+' nondeterminism on '+name);
  summary[name]=first.metrics;
  if(name==='three/pressure'||name==='four/pressure'){
   const expected=name.startsWith('three')?[[1,0,0,3],[1,1,1,1]]:[[1,0,0,4],[1,1,1,2]];
   assert.deepEqual(first.loads.slice(0,4),expected[Number(revision==='candidate')]);
  }
 }
 if(revisions.includes(revision)&&summaries.length)assert.deepEqual(summary,summaries[0]);
 summaries.push(summary);
 console.log(revision,JSON.stringify(summary.combined));
}
const baseline=summaries[0],current=summaries.at(-1);
for(const [name,metrics] of Object.entries(current)){
 if(name.startsWith('departure/'))assert.deepEqual(metrics,baseline[name]);
}
assert.ok(current.combined.stackedDistant<baseline.combined.stackedDistant);
assert.ok(current.combined.extra<baseline.combined.extra);
console.table(traces.map(({name})=>({
 name,baselinePeak:baseline[name].peak,candidatePeak:current[name].peak,
 baselineExtra:baseline[name].extra,candidateExtra:current[name].extra,
 baselineWait:baseline[name].totalWait,candidateWait:current[name].totalWait
})));
