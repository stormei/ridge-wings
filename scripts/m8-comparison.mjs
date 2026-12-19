// Standard crossings only. Keep warm cache pairs separate from fresh ones.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {measure as measureM7,compare as compareM7} from './m7-comparison.mjs';

function pipelineCount(data,key){
 const value=data[key];
 assert.match(value,/^\d+$/);
 return Number(value);
}

export function measure(capture,group){
 const row=measureM7(capture);
 const {sample:s}=capture;
 for(const field of ['syncProfile','timeline','uploadPolicy'])
  assert.ok(!Object.hasOwn(s,field),'Exclude nonstandard capture '+field);
 assert.equal(s.warm===undefined?false:s.warm,group==='warm','Wrong cache condition');
 const pipeline={};
 for(const key of ['pipelinesSync','pipelinesWarm','pipelinesFailed']){
  const initial=pipelineCount(s.start,key);
  const delta=pipelineCount(s.end,key)-initial;
  assert.ok(delta>=0,'Pipeline counter reset');
  pipeline[key]={initial,delta};
 }
 // Older runs have no time origin for the stall list. Do not mix setup
 // draws with measured ones or infer that no stalls occurred.
 const timed=s.first!==undefined||s.last!==undefined;
 assert.ok(timed||group==='history','Missing RAF clock');
 if(timed)assert.ok(Number.isFinite(s.first)&&s.first>=0&&Math.abs(s.last-s.first-row.ms)<.01);
 const draws=timed?JSON.parse(s.end.flightPassStalls):null;
 if(timed){
  assert.ok(Array.isArray(draws));
  for(const draw of draws){
   assert.ok([draw.at,draw.cpu,draw.stages.syncObjects].every(x=>Number.isFinite(x)&&x>=0));
   assert.ok(Number.isSafeInteger(draw.pipelines)&&draw.pipelines>=0);
  }
 }
 const gaps=[];
 let t=0;
 for(const gap of s.gaps){
  if(gap>20)gaps.push({t,gap});
  t+=gap;
 }
 function window(start,end){
  const inWindow=ms=>ms>=start&&ms<end;
  const slow=gaps.filter(g=>inWindow(g.t));
  const stalls=draws?.filter(d=>inWindow(d.at-s.first));
  const sync=stalls?.filter(d=>d.stages.syncObjects>20);
  return {over20:slow.length,over50:slow.filter(g=>g.gap>50).length,
   recorded:stalls?{count:stalls.length,cpuOver30:stalls.filter(d=>d.cpu>30).length,
    syncOver20:sync.length,withPipeline:stalls.filter(d=>d.pipelines>0).length,
    syncOver20WithPipeline:sync.filter(d=>d.pipelines>0).length,
    peakSyncMs:stalls.length?Math.max(...stalls.map(d=>d.stages.syncObjects)):null}:null};
 }
 const windows={all:window(0,row.ms),initial:window(0,5000),late:window(18000,23000)};
 return {...row,pipeline,windows,stallListAtCapacity:draws?draws.length>=80:null};
}

function totals(rows){
 const sum=f=>rows.reduce((n,row)=>n+f(row),0);
 const windows={};
 for(const name of ['all','initial','late']){
  const value=r=>r.windows[name];
  windows[name]={over20:sum(r=>value(r).over20),over50:sum(r=>value(r).over50),
   syncOver20:sum(r=>value(r).recorded.syncOver20),
   syncOver20WithPipeline:sum(r=>value(r).recorded.syncOver20WithPipeline)};
 }
 return {runs:rows.length,windows,pipelinesSync:sum(r=>r.pipeline.pipelinesSync.delta),
  pipelinesWarm:sum(r=>r.pipeline.pipelinesWarm.delta),pipelinesFailed:sum(r=>r.pipeline.pipelinesFailed.delta)};
}

export function comparePairs(rows){
 assert.ok(rows.length>0&&rows.length%2===0,'Expected complete M7 M8 pairs');
 // M7 computes the same pair deltas and medians but names the two slots
 // M6 and M7. Translate only the labels and preserve the sign convention.
 const {pairs,medians}=compareM7([],rows);
 return {pairs:pairs.map(({m6,m7,change})=>({m7:m6,m8:m7,change})),
  medians:{m7:medians.m6,m8:medians.m7,pairedChange:medians.pairedChange},
  totals:{m7:totals(pairs.map(p=>p.m6)),m8:totals(pairs.map(p=>p.m7))}};
}

export function run(args){
 const files=new Set(),report={};
 let group;
 const dirs=new Map();
 for(const arg of args){
  if(arg.startsWith('--')){
   group=arg.slice(2);
   assert.ok(['history','cold','warm'].includes(group)&&!dirs.has(group),'Invalid group '+arg);
   dirs.set(group,[]);
  }else{
   assert.ok(group,'Supply --history, --cold or --warm');
   dirs.get(group).push(arg);
  }
 }
 assert.ok(dirs.size);
 for(const [mode,paths] of dirs){
  if(mode==='history')assert.equal(paths.length,8,'Supply M0 through M7 in order');
  const rows=paths.map(dir=>{
   const file=realpathSync(join(dir,'cross-country.json'));
   assert.ok(!files.has(file),'Repeated capture '+file);
   files.add(file);
   assert.ok(statSync(join(dir,'cross-country.png')).size>0);
   const row=measure(JSON.parse(readFileSync(file,'utf8')),mode);
   report.context??=row.context;
   assert.deepEqual(row.context,report.context,'Mismatched capture conditions');
   return {dir,...row};
  });
  report[mode]=mode==='history'?rows.map(({context,...row},i)=>({revision:'M'+i,...row})):comparePairs(rows);
 }
 return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 console.log(JSON.stringify(run(process.argv.slice(2)),null,2));
