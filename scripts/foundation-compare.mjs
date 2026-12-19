// Compare two complete foundation-benchmark runs on the same system.
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import config from '../benchmarks/foundation.json' with {type:'json'};

const [before,after]=process.argv.slice(2);
assert(before&&after&&resolve(before)!==resolve(after),'Supply distinct baseline and candidate directories');

function load(dir,scenario){
 const path=join(dir,scenario.id);
 const {system,plan,scenario:actual,sample,errors}=JSON.parse(readFileSync(path+'.json','utf8'));
 assert.deepEqual(actual,scenario,path+' scenario changed');
 assert.deepEqual(errors,[],path+' browser errors');
 assert(statSync(path+'.png').size>0,path+' missing capture');
 assert.equal(sample.end.renderer,'webgpu');
 if(!scenario.inspection)assert.equal(JSON.parse(sample.end.as33Me).station,'cockpit');
 const {fps,median,p95,p99,width,height,gaps,settings}=sample;
 assert([fps,median,p95,p99].every(n=>Number.isFinite(n)&&n>0),path+' invalid timing');
 assert(gaps.reduce((sum,n)=>sum+n,0)>=(scenario.durationMs??5000)-.01,path+' truncated run');
 const rendered=JSON.parse(sample.end.flightPerformance).fps;
 assert(Number.isFinite(rendered)&&rendered>0,path+' invalid simulator FPS');
 const {browser,cpu,ram,kernel}=system;
 return {context:{browser,cpu,ram,kernel,width,height,settings,plan},fps,rendered,median,p95,p99};
}

const rows=[];
for(const scenario of config.scenarios){
 const a=load(before,scenario),b=load(after,scenario);
 assert.deepEqual(a.context,b.context,scenario.id+' incompatible benchmark inputs');
 const {cpu,ram,width,height}=b.context;
 const laptop=cpu==='Apple M5'&&ram===16*1024**3&&width===1920&&height===1080;
 rows.push({scenario:scenario.id,'M0 FPS':a.fps.toFixed(2),'M1 FPS':b.fps.toFixed(2),
  'median ms':b.median.toFixed(2),'p95 ms':b.p95.toFixed(2),'p99 ms':b.p99.toFixed(2),
  'p99 change ms':Number((b.p99-a.p99).toFixed(2)) || 0,
  'M5 30 FPS':laptop?(Math.min(b.fps,b.rendered)>=30?'PASS':'FAIL'):'NOT VERIFIED'});
}
console.table(rows);
if(rows.some(row=>row['M5 30 FPS']==='FAIL'))process.exitCode=1;
