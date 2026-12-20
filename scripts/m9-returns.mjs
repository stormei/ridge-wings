// Use only validated, uninstrumented hour runs. This window was selected
// from M6–M8 observations before examining any M9 intervals.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze} from './m6-endurance.mjs';

function stats(intervals){
 let ms=0,max=0,over20=0,over50=0,over100=0;
 for(const gap of intervals){
  assert.ok(Number.isFinite(gap)&&gap>0);
  ms+=gap;
  max=Math.max(max,gap);
  if(gap>20)over20++;
  if(gap>50)over50++;
  if(gap>100)over100++;
 }
 return {frames:intervals.length,ms,fps:1000*intervals.length/ms,max,over20,over50,over100};
}

export function windows(rows){
 assert.ok(rows.length&&rows.length%2===0,'Need complete round trips');
 const near=[],other=[],hidden=[];
 let delayedReturns=0;
 for(const [i,{leg,gaps,resources}] of rows.entries()){
  assert.equal(leg,i%2);
  assert.equal(gaps.length,1800);
  if(leg){
   const window=gaps.slice(948,954);
   if(window.some(g=>g>20))delayedReturns++;
   near.push(...window);
   other.push(...gaps.slice(0,948),...gaps.slice(954));
  }else{
   other.push(...gaps);
   if(resources.hiddenAirfieldMeshes!=null)hidden.push(resources.hiddenAirfieldMeshes);
  }
 }
 return {trips:rows.length/2,delayedReturns,near:stats(near),other:stats(other),
  hidden:!hidden.length?null:[Math.min(...hidden),Math.max(...hidden)],
  removals:rows.at(-1).resources.meshesRemoved-rows[0].resources.meshesRemoved};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const runs=process.argv.slice(2).map(dir=>JSON.parse(readFileSync(resolve(dir,'results.json'))));
 assert.ok(runs.length>=2,'Supply two or more different milestones');
 const legs=Math.min(...runs.map(r=>r.results.length));
 const names=new Set();
 const rows=runs.map(data=>{
  const {name,sha}=data.system.revision;
  assert.ok(!names.has(name),'Duplicate milestone');
  names.add(name);
  for(const key of ['cpu','memory','browser'])assert.equal(data.system[key],runs[0].system[key]);
  const {timing}=analyze(data);
  return {name,sha,timing,full:windows(data.results),matched:windows(data.results.slice(0,legs))};
 });
 console.log(JSON.stringify(rows,null,2));
}
