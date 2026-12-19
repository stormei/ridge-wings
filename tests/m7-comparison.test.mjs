import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../benchmarks/foundation.json' with {type:'json'};
import {measure,compare} from '../scripts/m7-comparison.mjs';

function capture(){
 const scenario=config.scenarios.find(s=>s.id==='cross-country');
 const weather={...config.weather,dropoff:{x:scenario.x,z:scenario.z},'dropoff-height-ft':scenario.aglFt};
 const shared={renderer:'webgpu',as33Me:'{"station":"cockpit"}',flightPerformance:'{"fps":49}'};
 const counters={full:7,partial:1,fallbacks:0,reusedBytes:300,uploadedBytes:4*2**20,hidden:1};
 return {errors:[],scenario,plan:{location:'bjorli',mode:'free',realism:0,weather},
  system:{browser:'chrome',cpu:'test',ram:2**32,kernel:'os',outDir:'build'},
  sample:{...config.viewport,events:{createShaderModule:1},
   settings:{'condition-date':'2026-06-21','time-of-day':'14','cloud-quality':'low',
    'trees-setting':'high','weather-preset':'soaring'},
   start:{...shared,terrainAtlas:JSON.stringify(counters)},
   end:{...shared,terrainAtlas:JSON.stringify({...counters,partial:3,hidden:2,uploadedBytes:7*2**20})},
   gaps:[...Array(1492).fill(20),...Array(4).fill(25),50,51],fps:1498*1000/30041,p95:20,p99:20}};
}

test('strict slow interval counts and byte deltas exclude startup',()=>{
 const row=measure(capture());
 assert.equal(row.over20,6);
 assert.equal(row.over20BySecond.at(-1),6);
 assert.equal(row.over50,1);
 assert.equal(row.max,51);
 assert.equal(row.totalBaseMiB,7);
 assert.equal(row.intervalBaseMiB,3);
 assert.equal(row.atlas.hidden,1);
 assert.equal(row.atlas.partial,2);
});

test('altered, truncated and failed captures are rejected',()=>{
 for(const mutate of [
  x=>x.sample.atlasLatency=[],x=>x.sample.gaps.pop(),x=>x.sample.gaps[0]=NaN,x=>x.sample.p99=25,
  x=>x.sample.width=960,x=>x.sample.end.renderer='webgl',
  x=>x.sample.settings['time-of-day']='17',x=>x.errors.push('failed'),
  x=>x.sample.end.terrainAtlas='{}',x=>x.sample.end.as33Me='{"station":"other"}'
 ]){
  const data=capture();
  mutate(data);
  assert.throws(()=>measure(data));
 }
});

test('paired change is the median of within-pair differences',()=>{
 const base=measure(capture());
 const pairs=[1,3,20,21,10,19].map(over20=>({...base,over20}));
 const report=compare(Array(7).fill(base),pairs);
 assert.equal(report.medians.pairedChange.over20,2);
 assert.equal(report.medians.m7.over20,19);
 assert.equal(report.medians.m6.over20,10);
 assert.equal(report.changeFromHistory[6].over20,13);
 assert.throws(()=>compare([],pairs.slice(1)));
 assert.throws(()=>compare([base],pairs));
 const other=capture();
 other.system.browser='different';
 assert.throws(()=>compare([],[base,measure(other)]),/Mismatched/);
});
