import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../benchmarks/foundation.json' with {type:'json'};
import {measure,comparePairs} from '../scripts/m8-comparison.mjs';

function capture(warm=false){
 const scenario=config.scenarios.find(s=>s.id==='cross-country');
 const weather={...config.weather,dropoff:{x:scenario.x,z:scenario.z},'dropoff-height-ft':scenario.aglFt};
 const settings=Object.fromEntries(['condition-date','time-of-day','cloud-quality','trees-setting','weather-preset']
  .map(k=>[k,String(weather[k])]));
 const start={renderer:'webgpu',as33Me:'{"station":"cockpit"}',flightPerformance:'{"fps":60}',
  terrainAtlas:JSON.stringify({full:7,partial:3,uploadedBytes:100,reusedBytes:40,fallbacks:0}),
  pipelinesSync:'120',pipelinesWarm:'10',pipelinesFailed:'0'};
 const first=5000;
 const stalls=[-10,0,5000,18000,23000,30000].map((offset,i)=>({
  at:first+offset,stages:{syncObjects:i===1?20:21},cpu:32,pipelines:1
 }));
 const end={...start,pipelinesSync:'124',flightPassStalls:JSON.stringify(stalls)};
 const gaps=Array(1500).fill(20);
 // Each inserted long gap replaces a whole multiple of 20 ms in the 30 s track.
 for(const [offset,count] of [[23000,4],[18000,3],[5000,2],[0,2]])gaps.splice(offset/20,count,count*20);
 return {scenario,plan:{location:'bjorli',mode:'free',realism:0,weather},
  system:{browser:'chrome',cpu:'cpu',kernel:'os',ram:100,outDir:'build'},errors:[],
  sample:{...config.viewport,settings,events:{createShaderModule:1},warm,first,last:first+30000,
   gaps,start,end,fps:gaps.length/30,p95:20,p99:20}};
}

test('gap and stall windows exclude setup and are half open by start time',()=>{
 const {windows,pipeline}=measure(capture(),'cold');
 assert.equal(windows.all.over20,4);
 assert.equal(windows.all.over50,2);
 assert.equal(windows.initial.over20,1);
 assert.equal(windows.initial.over50,0);
 assert.equal(windows.late.over20,1);
 assert.equal(windows.late.over50,1);
 assert.equal(windows.all.recorded.count,4);
 assert.equal(windows.initial.recorded.syncOver20,0);
 assert.equal(windows.late.recorded.syncOver20WithPipeline,1);
 assert.equal(pipeline.pipelinesSync.delta,4);
});

test('historical missing clocks leave stage attribution unavailable',()=>{
 const data=capture();
 delete data.sample.first;
 delete data.sample.last;
 assert.equal(measure(data,'history').windows.late.recorded,null);
 assert.throws(()=>measure(data,'cold'));
});

test('exclude instrumentation, cache mismatches and invalid clock and counter deltas',()=>{
 for(const field of ['timeline','syncProfile','uploadPolicy','atlasLatency']){
  const data=capture();
  data.sample[field]=null;
  assert.throws(()=>measure(data,'cold'));
 }
 assert.throws(()=>measure(capture(true),'cold'));
 assert.throws(()=>measure(capture(),'warm'));
 const data=capture();
 data.sample.last++;
 assert.throws(()=>measure(data,'cold'));
 data.sample.last--;
 data.sample.end.pipelinesSync='100';
 assert.throws(()=>measure(data,'cold'));
});

test('M8 minus M7 pair labels, totals and median signs survive conversion',()=>{
 const a=measure(capture(true),'warm');
 const b={...a,fps:a.fps+1};
 const report=comparePairs([a,b,a,b]);
 assert.equal(report.medians.pairedChange.fps,1);
 assert.equal(report.pairs[0].m8.fps,b.fps);
 assert.equal(report.totals.m7.windows.initial.over20,2);
 assert.equal(report.totals.m8.windows.late.syncOver20WithPipeline,2);
 assert.throws(()=>comparePairs([a]));
});
