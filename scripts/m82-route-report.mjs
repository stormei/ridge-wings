import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const {passed,start,power,endPower,errors,failures,samples}=JSON.parse(readFileSync(join(process.argv[2],'route.json')));
assert.ok(passed);
assert.deepEqual(errors,[]);
const end=samples.at(-1);
const frameStats=group=>{
 const frames=group.flatMap(s=>s.gaps.map(gap=>({gap,cpu:0,render:0})));
 const {fps,low1,p99,p95,stalls}=summarizeFrames(frames);
 // Normal and accelerated runs have very different numbers of frames.
 const max=frames.reduce((largest,f)=>Math.max(largest,f.gap),0);
 return {fps,low1,p99,p95,stalls,max,intervals:frames.length,perThousand:1000*stalls/frames.length};
};
const range=key=>{
 const values=samples.map(s=>s[key]).filter(Number.isFinite);
 assert.ok(values.length);
 return [values[0],Math.max(...values),values.at(-1)];
};
const milestones={};
for(const s of samples){
 const phase=s.phase??'away';
 milestones[phase]??={distance:s.distance,sim:s.sim,alt:s.msl};
}
const approach=samples.filter(s=>s.distance<5000);
// Distances are sampled at the end of the interval, not exact event poses.
const worst=samples.flatMap(s=>s.gaps.filter(g=>g>50).map(ms=>({ms,distance:s.distance,phase:s.phase??'away'})))
 .sort((a,b)=>b.ms-a.ms).slice(0,10);
// Count actual footprint coverage. A ring listed as enabled can still
// trail the aircraft during a slow imagery or elevation request.
function peakBetween(min,max){
 let peak=null;
 for(const sample of samples.slice(1)){
  if(sample.distance<min||sample.distance>max)continue;
  for(const gap of sample.gaps)peak=Math.max(peak??0,gap);
 }
 return peak;
}
const report={start,power,endPower,failures,milestones,worst,
 sim:end.sim,wall:end.wall,ticks:end.ticks,frames:end.frames,closest:end.closest,clearance:end.clearance,
 maxStep:end.maxStep,msl:end.msl,ias:range('ias'),coverageMisses:samples.filter(s=>!s.coverage.length).length,
 samples:samples.length,maxFallback:Math.max(...samples.map(s=>s.fallback)),maxWaterTiles:Math.max(...samples.map(s=>s.water?.resident||0)),
 arrivals:approach.filter(s=>s.field?.grounded&&s.field.loaded===3&&!s.field.errors.length&&s.lighting?.fieldGain===1).length,approachSamples:approach.length,
 approachZ19:approach.filter(s=>s.coverage.includes(19)).length,
 peakMs:{afterFirstSample:peakBetween(0,Infinity),visibility:peakBetween(10300,11400),facilities:peakBetween(3800,4400)},
 cover:end.cover,availability:end.availability,water:end.water,stats:frameStats(samples),arrival:frameStats(approach),
 memory:Object.fromEntries(['heap','backing','rendererRSS','GPURSS'].map(k=>[k,range(k)]))};
console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(3):v,2));
