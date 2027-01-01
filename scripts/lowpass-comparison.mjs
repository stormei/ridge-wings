// Treat whole sessions as the unit of comparison. Do not pool fast legs
// from different machines or discard a slow return to the starting build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assessReplay} from './lowpass-pacing.mjs';

function scheduling(r){
 return {probeBands:!!r.flight?.bands,exteriorQueue:!!r.flight?.exteriorQueue,primeTerrain:!!r.flight?.departure,terrainV2:r.flight?.terrainV2==='bound',terrainM2:!!r.flight?.terrainM2?.last?.count,terrainM3:r.flight?.terrainM3==='bound'};
}
function conditions(r){
 const {at,thermal,...power}=r.host.power;
 const {outDir,route,seconds,legs,browser,adapter,host,format,ktx,takram}=r;
 const url=new URL(r.url);
 const switches={...r.flight?.trial,...scheduling(r)};
 for(const key of ['terrainFlow','gpuFlow','terrainDetail','probeBands','exteriorQueue','primeTerrain','terrainV2','terrainM2','terrainM3']){
  if(switches[key]){
   assert.deepEqual(url.searchParams.getAll(key),['1']);
   url.searchParams.delete(key);
  }else assert.ok(!url.searchParams.has(key));
 }
 if(r.shadowPacking==='single'){
  assert.deepEqual(url.searchParams.getAll('shadowpack'),['1']);
  url.searchParams.delete('shadowpack');
 }else assert.ok(!url.searchParams.has('shadowpack'));
 assert.ok(outDir&&route&&host.cpu&&browser&&r.url&&r.frames?.length);
 return {route,seconds,legs,takram,browser,adapter,host:{...host,power},format,ktx,
  query:url.search,clouds:[...new Set(r.frames.map(f=>f.clouds+'/'+f.march))].sort(),
  mirror:[...new Set(r.frames.map(f=>f.mirror).filter(Boolean))].sort(),
  trees:[...new Set(r.frames.map(f=>f.trees))].sort()};
}

export function compareLowPass(runs){
 assert.equal(runs.length,4,'Expected A B B A');
 const [a,b,b2,a2]=runs;
 assert.ok(a.outDir===a2.outDir&&b.outDir===b2.outDir&&a.outDir!==b.outDir,'Expected two distinct builds A B B A');
 assert.equal(a.shadowPacking,a2.shadowPacking);
 assert.equal(b.shadowPacking,b2.shadowPacking);
 assert.deepEqual(scheduling(a),scheduling(a2));
 assert.deepEqual(scheduling(b),scheduling(b2));
 assert.deepEqual(a.flight?.trial??null,a2.flight?.trial??null);
 assert.deepEqual(b.flight?.trial??null,b2.flight?.trial??null);
 const settings=conditions(a);
 const sessions=runs.map((r,i)=>{
  assert.ok(r.timingOnly&&!r.diagnostic&&r.hidden===false&&!r.adapter.isFallbackAdapter);
  assert.deepEqual(r.errors,[]);
  assert.deepEqual(conditions(r),settings,'Mismatched settings or sampled quality');
  if(i)assert.ok(r.host.power.at>=runs[i-1].powerEnd.at,'Overlapping or unordered runs');
  assert.equal(r.powerEnd.source,r.host.power.source);
  assert.equal(r.powerEnd.lid,r.host.power.lid);
  const quality=assessReplay(r);
  assert.ok(quality.checks.native&&quality.checks.webgpu);
  assert.ok(Math.abs(r.end-r.start-r.gaps.reduce((v,g)=>v+g,0))<.01,'Missing frame intervals');
  const elapsed=r.end-r.start;
  assert.ok(r.legs===4&&r.seconds===80&&quality.checks.duration,'Incorrect replay duration');
  assert.ok(r.powerEnd.at>=r.host.power.at+elapsed,'Invalid power sample times');
  assert.equal(r.frames.length,r.seconds+1,'Incomplete pose samples');
  const tolerance=Math.max(quality.total.max,.1);
  for(const [j,f] of r.frames.entries()){
   const ref=a.frames[j];
   assert.ok(f.ms+1e-6>=j*1000&&f.ms<=j*1000+tolerance+1e-6&&f.ms<=elapsed+.001);
   // Matched paths run below 50 m/s. Samples can fall on different ticks.
   assert.ok(Math.hypot(f.x-ref.x,f.y-ref.y,f.z-ref.z)<=.05*Math.abs(f.ms-ref.ms)+.01,'Unmatched camera path');
  }
  return {build:r.outDir,trial:r.flight?.trial,scheduling:scheduling(r),shadowPacking:r.shadowPacking??'reference',thermal:[r.host.power.thermal,r.powerEnd.thermal],
   ...quality.total,median:quality.median,over33:quality.over33,passed:quality.passed,
   legs:quality.legs.map(v=>v?.fps)};
 });
 const [x,y,z,w]=sessions.map(s=>s.fps);
 return {settings,sessions,controlSpread:Math.abs(x-w),candidateSpread:Math.abs(y-z),
  pairedFpsDeltas:[y-x,z-w],meanDeltaFps:((y-x)+(z-w))/2,
  thermalStates:[...new Set(sessions.flatMap(s=>s.thermal))],
  bothCandidateRunsPassed:sessions[1].passed&&sessions[2].passed};
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
 const reports=process.argv.slice(2).map(label=>{
  assert.match(label,/^[\w-]+$/);
  return JSON.parse(readFileSync('tmp/bjorli10/'+label+'/lowpass.json','utf8'));
 });
 const result=compareLowPass(reports);
 console.log(JSON.stringify(result,null,2));
 if(!result.bothCandidateRunsPassed)process.exitCode=1;
}
