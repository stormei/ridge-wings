// Recompute the 30 s live crossing from raw RAF gaps. Each pair is supplied
// in baseline/candidate order, independent of the actual launch order.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import config from '../benchmarks/foundation.json' with {type:'json'};
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const crossing=config.scenarios.find(s=>s.id==='cross-country');
const weather={...config.weather,dropoff:{x:crossing.x,z:crossing.z},'dropoff-height-ft':crossing.aglFt};
const settings=Object.fromEntries(['condition-date','time-of-day','cloud-quality','trees-setting','weather-preset']
 .map(k=>[k,String(weather[k])]));
const positive=n=>Number.isFinite(n)&&n>0;
const sum=a=>a.reduce((s,x)=>s+x,0);
const median=values=>{
 const a=values.slice().sort((a,b)=>a-b);
 return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
};

export function measure({system,scenario,plan,sample,errors}){
 assert.deepEqual(errors,[]);
 assert.ok(!Object.hasOwn(sample,'atlasLatency'),'Exclude profiled captures from pacing comparisons');
 assert.deepEqual(scenario,crossing);
 assert.deepEqual(plan,{location:'bjorli',mode:'free',realism:0,weather});
 const {browser,cpu,ram,kernel,outDir}=system;
 assert.ok([browser,cpu,kernel,outDir].every(s=>typeof s==='string'&&s.length)&&positive(ram));
 const {width,height,gaps,start,end}=sample;
 assert.deepEqual({width,height},config.viewport);
 assert.deepEqual(sample.settings,settings);
 assert.ok(positive(sample.events.createShaderModule));
 const [before,after]=[start,end].map(data=>{
  assert.equal(data.renderer,'webgpu');
  assert.equal(JSON.parse(data.as33Me).station,'cockpit');
  return JSON.parse(data.terrainAtlas);
 });
 const rendered=JSON.parse(end.flightPerformance).fps;
 assert.ok(positive(rendered));
 assert.ok(Array.isArray(gaps)&&gaps.length&&gaps.every(positive));
 const ms=sum(gaps);
 assert.ok(ms>=crossing.durationMs-.01&&ms-gaps.at(-1)<crossing.durationMs+.01,'Invalid duration');
 const {fps,p95,p99,stalls,low1}=summarizeFrames(gaps.map(gap=>({gap})));
 for(const [key,value] of Object.entries({fps,p95,p99})){
  assert.ok(positive(sample[key])&&Math.abs(value-sample[key])<1e-6,'Invalid '+key);
 }
 // Count by interval start. Keep both startup and steady flight in the
 // headline figures, even when the last terrain ring arrives late.
 const over20BySecond=Array(Math.ceil(crossing.durationMs/1000)).fill(0);
 let elapsed=0;
 for(const gap of gaps){
  if(gap>20)over20BySecond[Math.floor(elapsed/1000)]++;
  elapsed+=gap;
 }
 const atlas={};
 for(const key of ['full','partial','uploadedBytes','reusedBytes','fallbacks','shiftCopies','hidden']){
  if(['shiftCopies','hidden'].includes(key)&&!(key in before)&&!(key in after))continue;
  assert.ok(Number.isSafeInteger(before[key])&&Number.isSafeInteger(after[key])&&
   after[key]>=before[key]&&before[key]>=0,'Invalid atlas '+key);
  atlas[key]=after[key]-before[key];
 }
 return {context:{browser,cpu,ram,kernel,width,height,plan,settings},outDir,ms,frames:gaps.length,
  fps,rendered,low1,p95,p99,max:gaps.reduce((a,b)=>Math.max(a,b)),
  over20BySecond,over20:sum(over20BySecond),over50:stalls,
  initialAtlases:before.liveAtlases??null,finalAtlases:after.liveAtlases??null,
  totalBaseMiB:after.uploadedBytes/2**20,intervalBaseMiB:atlas.uploadedBytes/2**20,atlas};
}

const metrics=['fps','p95','p99','low1','max','over20','over50','totalBaseMiB','intervalBaseMiB'];
function delta(a,b){
 return Object.fromEntries(metrics.map(k=>[k,b[k]-a[k]]));
}
function medians(rows){
 return Object.fromEntries(metrics.map(k=>[k,median(rows.map(r=>r[k]))]));
}
export function compare(history,pairs){
 assert.ok(history.length===0||history.length===7,'Supply M0 through M6 in order');
 assert.ok(pairs.length%2===0&&history.length+pairs.length>0,'Supply complete M6 M7 pairs');
 const all=[...history,...pairs];
 const context=all[0].context;
 for(const row of all)assert.deepEqual(row.context,context,'Mismatched capture conditions');
 const strip=({context,...rest})=>rest;
 const report={context,history:history.map((r,i)=>({revision:'M'+i,...strip(r)}))};
 if(!pairs.length)return report;
 report.pairs=[];
 const m6=[],m7=[];
 for(let i=0;i<pairs.length;i+=2){
  const a=pairs[i],b=pairs[i+1];
  m6.push(a);
  m7.push(b);
  report.pairs.push({m6:strip(a),m7:strip(b),change:delta(a,b)});
 }
 report.medians={m6:medians(m6),m7:medians(m7),pairedChange:medians(report.pairs.map(p=>p.change))};
 report.changeFromHistory=history.map((r,i)=>({revision:'M'+i,...delta(r,report.medians.m7)}));
 return report;
}

export function run(args){
 const history=args[0]==='--history'?args.slice(1,8):[];
 const rest=args.slice(history.length?8:0);
 assert.ok(!rest.length||rest[0]==='--pairs'&&rest.length>=3,'Use [--history M0 ... M6] [--pairs M6 M7 ...]');
 const files=new Set();
 function load(dir){
  const file=realpathSync(join(dir,'cross-country.json'));
  assert.ok(!files.has(file),'Repeated input '+file);
  files.add(file);
  assert.ok(statSync(join(dir,'cross-country.png')).size>0);
  return {dir,...measure(JSON.parse(readFileSync(file,'utf8')))};
 }
 return compare(history.map(load),rest.slice(1).map(load));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(run(process.argv.slice(2)),null,2));
}
