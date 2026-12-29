// Compare fresh warm controls separately from the archived eight-flight series.
// The timing flights run in ascending order, memory flights in reverse.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {report} from './m74-report.mjs';
import plan from '../benchmarks/m74.json' with {type:'json'};

const dirs=process.argv.slice(2);

const labels=['M76','M77','M78','M79','M80'];
if(dirs[0]==='--m81'){dirs.shift();labels.push('M81');}
assert.equal(dirs.length,2*labels.length);
function read(paths,mode){
 return paths.map((dir,i)=>{
  const f=JSON.parse(readFileSync(join(dir,'flight.json'),'utf8'));
  assert.equal(f.mode,mode);
  assert.equal(f.width,plan.viewport.width);
  assert.equal(f.height,plan.viewport.height);
  assert.equal(f.meNativeDeck?.parts??0,[0,71,285,285,285,285][i]);
  assert.equal(f.meSubmission,i>=3?'babylon':undefined);
  assert.equal(f.meOptimized,i>=4?'m80':undefined);
  assert.equal(f.mePacing,i===5?'m81':undefined);
  return report(dir);
 });
}
const pace=read(dirs.slice(0,labels.length),'pace'),memory=read(dirs.slice(labels.length).reverse(),'memory');
function row(name,values,measure,n=2){
 console.log('| '+[name,...values.map(f=>measure(f).toFixed(n))].join(' | ')+' |');
}
console.log('| Metric | '+labels.join(' | ')+' |');
console.log('| --- |'+' ---: |'.repeat(labels.length));
for(const phase of plan.phases)row(phase+' FPS',pace,f=>f[phase].fps);
row('Final after 3 s FPS',pace,f=>f.afterThreeSeconds.fps);
row('Final p95 ms',pace,f=>f.Final.p95,1);
row('Final gaps over 50 ms',pace,f=>f.Final.long,0);
row('First 3 s gaps over 50 ms',pace,f=>f.Final.long-f.afterThreeSeconds.long,0);
for(const [label,field] of [['Peak','peak'],['Parked after GC','postGC']]){
 for(const [key,metric] of Object.entries({heap:'JS heap',backing:'backing storage',rendererRSS:'renderer RSS',gpuRSS:'GPU process RSS'}))
  row(label+' '+metric+' MiB',memory,f=>f.memory[key][field],0);
}
