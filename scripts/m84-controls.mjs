// Opposite-order M81–M84 or M81–M85 controls. Average the two flight-level metrics
// separately so a slow flight cannot lose weight by rendering fewer frames.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import plan from '../benchmarks/m74.json' with {type:'json'};

assert.equal(process.argv.length,4,'Supply forward and reverse M74 report JSON files');
const [a,b]=process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,'utf8')));
assert.ok(a.length===4||a.length===5);
assert.equal(b.length,a.length);
b.reverse();
const seen=new Set();
for(const runs of [a,b]){
 for(const {dir,mode} of runs){
  assert.equal(mode,'pace');
  assert.ok(!seen.has(dir),'Duplicate flight');
  seen.add(dir);
  const f=JSON.parse(readFileSync(join(dir,'flight.json'),'utf8'));
  assert.equal(f.mePacing,'m81');
  assert.equal(f.width,plan.viewport.width);
  assert.equal(f.height,plan.viewport.height);
  assert.equal(Number(f.pipelinesFailed),0);
  assert.equal(f.renderer,'webgpu');
  assert.deepEqual(f.errors,[]);
 }
}
const pair=(phase,metric)=>a.map((f,i)=>{
 const x=f[phase][metric],y=b[i][phase][metric];
 assert.ok(Number.isFinite(x)&&Number.isFinite(y));
 return metric==='long'?x+y:((x+y)/2).toFixed(2);
}).join(' → ');
console.log('| Phase | Average FPS | Mean p95 ms | Mean 1% low FPS | Gaps over 50 ms, both flights |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for(const phase of ['Runway','Climb','Final','afterThreeSeconds','Flare','Rollout']){
 const fields=['fps','p95','low1','long'].map(key=>pair(phase,key));
 console.log('| '+[phase==='afterThreeSeconds'?'Final after 3 s':phase,...fields].join(' | ')+' |');
}
for(const [order,runs] of [['Forward',a],['Reverse',b]]){
 console.log('\n'+order+' runs in milestone order averaged '+runs.map(f=>f.Final.fps.toFixed(2)).join(' → ')+' FPS on final. Gaps over 50 ms were '+runs.map(f=>f.Final.long).join(' → ')+'.');
}
