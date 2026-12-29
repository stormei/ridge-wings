import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const {passed,start,power,endPower,errors,failures,samples}=JSON.parse(readFileSync(join(process.argv[2],'route.json')));
assert.ok(passed);
assert.deepEqual(errors,[]);
const end=samples.at(-1);
const frameStats=group=>{
 const {fps,low1,p99,p95,stalls}=summarizeFrames(group.flatMap(s=>s.gaps.map(gap=>({gap,cpu:0,render:0}))));
 return {fps,low1,p99,p95,stalls};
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
const report={start,power,endPower,failures,milestones,
 sim:end.sim,wall:end.wall,ticks:end.ticks,frames:end.frames,closest:end.closest,clearance:end.clearance,
 maxStep:end.maxStep,msl:end.msl,ias:range('ias'),coverageMisses:samples.filter(s=>!s.coverage.length).length,
 samples:samples.length,maxFallback:Math.max(...samples.map(s=>s.fallback)),maxWaterTiles:Math.max(...samples.map(s=>s.water?.resident||0)),
 arrivals:approach.filter(s=>s.field?.grounded&&s.field.loaded===3&&!s.field.errors.length&&s.lighting?.fieldGain===1).length,approachSamples:approach.length,
 cover:end.cover,availability:end.availability,water:end.water,stats:frameStats(samples),arrival:frameStats(approach),
 memory:Object.fromEntries(['heap','backing','rendererRSS','GPURSS'].map(k=>[k,range(k)]))};
console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(3):v,2));
