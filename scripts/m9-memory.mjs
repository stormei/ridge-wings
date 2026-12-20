// Compare support for live and paused memory trends without pooling samples.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,trend} from './m6-endurance.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};

const MiB=2**20,hour=3600000;
function reading(bytes){
 assert.ok(Number.isFinite(bytes)&&bytes>0,'Missing memory reading');
 return bytes/MiB;
}
function memory(row,collected){
 const page={heap:reading(row.heap.usedSize),backing:reading(row.heap.backingStorageSize)};
 if(!collected)return page;
 assert.equal(row.workers.length,4,'Incomplete worker set');
 const sum=key=>row.workers.reduce((n,w)=>n+reading(w[key]),0);
 return {...page,workerHeap:sum('usedSize'),workerBacking:sum('backingStorageSize'),
  originStorage:reading(row.storage.usage)};
}

export function sensitivity(rows,key,width){
 const points=rows.map(r=>({ms:r.ms,creations:r.creations,heapMiB:r[key]}));
 const start=points[0].ms,span=points.at(-1).ms-start;
 const quarter=p=>Math.min(3,Math.floor(4*(p.ms-start)/span));
 const baseline=trend(points,width);
 const slopes=[];
 for(const group of Map.groupBy(points,r=>Math.floor(r.creations/width)).values()){
  for(const [i,p] of group.entries())for(const q of group.slice(i+1)){
   const dt=q.ms-p.ms;
   if(dt>=span/2)slopes.push((q.heapMiB-p.heapMiB)*hour/dt);
  }
 }
 slopes.sort((a,b)=>a-b);
 const n=slopes.length;
 return {...baseline,longPairs:n,
  medianLongPairRate:n?(slopes[Math.floor((n-1)/2)]+slopes[Math.floor(n/2)])/2:null,
  omitQuarterRates:[0,1,2,3].map(i=>trend(points.filter(p=>quarter(p)!==i),width).MiBPerMotionHour)};
}

export function retention(data){
 const {results,route,system}=data;
 const paused=route.settleMs!==0;
 const checks=analyze(data,{diagnostic:paused});
 assert.ok(results.length>=4&&results.length%2===0,'Need two or more complete trips');
 if(paused){
  if(route.laps===null){
   assert.ok([1200000,hour].includes(route.minMotionMs)&&
    checks.motionMs>=route.minMotionMs,'Incomplete paused run');
   assert.deepEqual(route,{...standard,framesPerLeg:1800,laps:null,settleMs:1500,minMotionMs:route.minMotionMs});
  }else{
   assert.deepEqual(route,{...standard,framesPerLeg:120,laps:results.length/2,settleMs:1500});
  }
 }
 let ms=0;
 const returns=[];
 for(const r of results){
  for(const gap of r.gaps)ms+=gap;
  const measures=memory(r,paused);
  if(r.leg)returns.push({ms,creations:r.resources.bindGroups.createdSinceReset,...measures});
 }
 const first=memory(paused?results[1]:data.initial,true);
 const last=memory(paused?results.at(-1):data.final,true);
 const endpointsMiB={};
 for(const key of Object.keys(first))
  endpointsMiB[key]={start:first[key],end:last[key],delta:last[key]-first[key]};
 const rates={};
 for(const key of Object.keys(memory(results[1],paused)))
  rates[key]=[100,500].map(width=>sensitivity(returns,key,width));
 return {revision:system.revision,mode:checks.sampling,framesPerLeg:route.framesPerLeg,
  trips:returns.length,motionMs:ms,elapsedMs:checks.elapsedMs,maxResidualMs:checks.maxResidualMs,
  collectedFrom:paused?'first return':'before motion',endpointsMiB,
  returnSpanMs:returns.at(-1).ms-returns[0].ms,ratesMiBPerMotionHour:rates};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const paths=process.argv.slice(2).map(dir=>realpathSync(resolve(dir,'results.json')));
 assert.ok(paths.length&&new Set(paths).size===paths.length,'Supply distinct regional run directories');
 let environment;
 const runs=paths.map(path=>{
  const data=JSON.parse(readFileSync(path));
  const {cpu,memory,browser}=data.system;
  assert.ok(cpu&&memory&&browser);
  environment??={cpu,memory,browser};
  assert.deepEqual({cpu,memory,browser},environment);
  return {path,...retention(data)};
 });
 console.log(JSON.stringify({environment,runs},null,2));
}
