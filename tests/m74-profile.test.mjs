import test from 'node:test';
import assert from 'node:assert/strict';
import {phaseReport} from '../scripts/m74-report.mjs';

const rows=[...Array.from({length:8},(_,i)=>['Final',i===7?60:20,i*20,false]),['Climb',400,300,false]];
test('M74 isolates phases and uses slowest intervals for lows',()=>{
 const r=phaseReport({rows,samples:[]},'Final');
 assert.equal(r.n,8);
 assert.equal(r.fps,40);
 assert.equal(r.low1,1000/60);
 assert.equal(r.p99,60);
 assert.equal(r.long,1);
 assert.throws(()=>phaseReport({rows,samples:[]},'Climb'));
});
test('M74 removes previous cumulative work and counts delayed GPU publications once',()=>{
 const samples=[60,120,180,200].map(renderedFrames=>({
  phase:'Final',renderedFrames,
  flightPerformance:{cpu:renderedFrames<180?90:12,render:10,stages:{'physics + weather':1}},
  flightPasses:{frames:renderedFrames<180?60:180,mean:{sceneRender:renderedFrames<180?20:10},
   gpuSamples:{clouds:renderedFrames<180?10:45},gpuMedianMs:{clouds:3},last:{draws:80}}
 }));
 const r=phaseReport({rows,samples,mode:'gpu'},'Final');
 assert.equal(r.windows,1);
 assert.equal(r.cpu,12);
 assert.equal(r.stages.sceneRender,5);
 assert.equal(r.targets.clouds.fresh,35);
 assert.equal(r.draws,80);
});
test('M74 distinguishes unavailable timestamps from zero cost',()=>{
 const samples=[0,1].map(()=>({phase:'Final',flightGpuSamples:0,flightGpuTiming:'unavailable'}));
 assert.deepEqual(phaseReport({rows,samples,mode:'timer'},'Final').timer,{samples:0,smoothedRange:null});
});
test('M74 differences queue counters over only the covered intervals',()=>{
 const samples=[0,1].map(i=>({phase:'Final',t:20+i*100,
  uploads:{calls:200+i*100,small:50+i*25,bytes:1000+i*5120,submits:30+i*10},
  lakeMirror:{passes:3+i*2},foundation:{rgba8EstimateBytes:1048576}}));
 const r=phaseReport({rows,samples,mode:'memory'},'Final');
 assert.deepEqual(r.uploads,{frames:5,writesPerFrame:20,smallFraction:.25,KiBPerFrame:1,submitsPerFrame:2});
 assert.equal(r.mirrorPasses,2);
});
test('M74 combines submissions within the sampled callback and rejects missing readings',()=>{
 const queue=[{tick:15,phase:'Final',ms:10},{tick:15,phase:'Final',ms:8},{tick:30,phase:'Final',ms:12}];
 queue[1].labels=['ENLB lake reflection - RenderPass'];
 const data={mode:'queue',rows,samples:[],queue};
 assert.deepEqual(phaseReport(data,'Final').mirrorComparison,[
  {enabled:true,n:1,mean:18,overBudget:1},{enabled:false,n:1,mean:12,overBudget:0}
 ]);
 assert.deepEqual(phaseReport(data,'Final').queue,{n:2,mean:15,median:12,p95:18,max:18,overBudget:1});
 delete queue[1].ms;
 assert.throws(()=>phaseReport(data,'Final'),/Unresolved/);
});
