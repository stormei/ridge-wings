// Compare open-lid, AC-powered continuous hours in chronological order.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze} from './m6-endurance.mjs';
import {windows} from './m9-returns.mjs';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const controls={
 m8:'52790512b6f8a30c1e54de723ee34ff6ef5b3f97',
 m9:'051ea82eca8bb768e80239ca451106212f1136a0'
};

export function powerSummary({power,results}){
 assert.ok(Array.isArray(power)&&power.length===results.length+2,'Expected start, every leg and drain power samples');
 const thermal={nominal:0,fair:0,serious:0,critical:0,unknown:0};
 let maxOffsetMs=0,maxSpacingMs=0;
 for(const [i,s] of power.entries()){
  assert.ok(Number.isSafeInteger(s.at)&&s.at>0,'Invalid power timestamp');
  assert.equal(s.lid,'open','Expected open lid throughout');
  assert.equal(s.source,'ac','Expected AC throughout');
  assert.ok(Object.hasOwn(thermal,s.thermal),'Unexpected thermal reading');
  thermal[s.thermal]++;
  if(!i)continue;
  const spacing=s.at-power[i-1].at;
  assert.ok(spacing>0,'Nonmonotone power clock');
  maxSpacingMs=Math.max(maxSpacingMs,spacing);
  if(i<=results.length){
   const offset=s.at-power[0].at-results[i-1].wallMs;
   assert.ok(Math.abs(offset)<=5000,'Power samples misaligned with motion');
   maxOffsetMs=Math.max(maxOffsetMs,Math.abs(offset));
  }
 }
 return {start:power[0].at,end:power.at(-1).at,startThermal:power[0].thermal,thermal,maxOffsetMs,maxSpacingMs,
  changes:power.flatMap(({thermal:state,at},i)=>i&&power[i-1].thermal!==state?
   [{afterLeg:i<=results.length?i:'drain',ms:at-power[0].at,state}]:[])};
}

function prefix(rows){
 const gaps=rows.flatMap(r=>r.gaps);
 const {fps,p95,p99,low1,stalls}=summarizeFrames(gaps.map(gap=>({gap})));
 const {atlas,resources}=rows.at(-1);
 const {full,partial,hidden,uploadedBytes}=atlas;
 const resets=resources.bindGroups.resets;
 for(const value of [full,partial,hidden,uploadedBytes,resets,...rows.map(r=>r.resources.meshesRemoved)])
  assert.ok(Number.isSafeInteger(value)&&value>=0,'Missing lifecycle counter');
 const phases=windows(rows);
 assert.ok(phases.removals>=0,'Removal counter regressed');
 return {frames:gaps.length,fps,p95,p99,low1,over20:phases.near.over20+phases.other.over20,over50:stalls,
  max:Math.max(phases.near.max,phases.other.max),phases,atlas:{full,partial,hidden,uploadedBytes},resets};
}

export function compare(runs){
 assert.ok(runs.length>=2,'Supply at least two runs');
 const legs=Math.min(...runs.map(r=>r.results.length));
 const names=new Set();
 let previousEnd;
 const rows=runs.map(run=>{
  const {system,results}=run,{name,sha}=system.revision;
  assert.ok(['m8','m9','m10'].includes(name),'Unexpected milestone');
  if(controls[name])assert.equal(sha,controls[name],'Use the pinned archived build');
  assert.notEqual(system.airfieldRetention,'off','Exclude retention overrides');
  for(const key of ['cpu','browser','memory']){
   assert.ok(system[key],'Missing system identity');
   assert.equal(system[key],runs[0].system[key],'Different '+key);
  }
  const power=powerSummary(run);
  const separationMs=previousEnd===undefined?null:power.start-previousEnd;
  assert.ok(separationMs===null||separationMs>=300000,'Supply chronological runs separated by five minutes');
  previousEnd=power.end;
  names.add(name);
  const {timing,quarters,motionMs,maxClockSkewMs,maxWallGapMs,initialPostGC,finalPostGC,closures,bindGroups}=analyze(run);
  const firstHour=quarters.slice(0,4);
  const fpsDriftPercent=100*(firstHour[3].fps/firstHour[0].fps-1);
  return {system,power,separationMs,matched:prefix(results.slice(0,legs)),firstHour,fpsDriftPercent,
   full:{legs:results.length,motionMs,maxClockSkewMs,maxWallGapMs,timing,closures,bindGroups,initialPostGC,finalPostGC}};
 });
 assert.ok(names.size>=2,'Need different milestones');
 return {legs,allStartsNominal:rows.every(r=>r.power.startThermal==='nominal'),rows};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const runs=process.argv.slice(2).map(dir=>JSON.parse(readFileSync(resolve(dir,'results.json'))));
 console.log(JSON.stringify(compare(runs),null,2));
}
