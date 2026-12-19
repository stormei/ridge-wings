// Summarize timings only for updates started during the measured window.
// A queue fence includes work already submitted and callback latency.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const paths=process.argv.slice(2);
assert.ok(paths.length,'Supply one or more profiled cross-country directories');
for(const dir of paths){
 const {errors,scenario,sample:s}=JSON.parse(readFileSync(join(dir,'cross-country.json')));
 assert.equal(scenario.id,'cross-country');
 assert.deepEqual(errors,[]);
 assert.equal(s.end.renderer,'webgpu');
 assert.ok(s.last-s.first>=scenario.durationMs);
 const {timestampQuery,rows,dropped,failed,pending}=s.atlasLatency;
 assert.equal(pending,0);
 assert.equal(failed,0);
 assert.equal(dropped,0);
 assert.equal(JSON.parse(s.end.terrainAtlas).fallbacks,0);
 const active=rows.filter(r=>r.startMs>=s.first&&r.startMs<s.last);
 assert.ok(active.length);
 // Even positive subintervals of a non-monotonic series are suspect.
 for(const row of active){
  if(!row.timestampsNs)continue;
  const t=row.timestampsNs.map(BigInt);
  assert.ok(t.length===3||t.length===5);
  const status=t.every(n=>n===0n)?'zero':t.some((n,i)=>i&&n<t[i-1])?'decreasing':
   t.every(n=>n===t[0])?'equal':'read';
  assert.equal(row.timing,status);
  const span=i=>t[i+1]>t[i]?Number(t[i+1]-t[i])/1e6:null;
  assert.equal(row.shiftGpuMs,span(0));
  assert.equal(row.stripsGpuMs,span(1));
  assert.equal(row.mipGpuMs,t.length===5?span(3):null);
 }
 const rejected=active.filter(r=>r.timing==='decreasing');
 const policy=JSON.parse(s.end.frameBudget).terrainUploads;
 assert.equal(policy,s.uploadPolicy??'adaptive');
 // Associate each start with the containing RAF interval, merging
 // multiple starts. This is temporal overlap only, not causal attribution.
 const touched=new Set();
 let t=s.first;
 for(const [i,gap] of s.gaps.entries()){
  if(active.some(r=>r.startMs>=t&&r.startMs<t+gap))touched.add(i);
  t+=gap;
 }
 assert.ok(Math.abs(t-s.last)<.01);
 const long=s.gaps.map((v,i)=>v>20?i:-1).filter(i=>i>=0);
 console.log({uploadIntervals:touched.size,above20:long.length,above20WithUpload:long.filter(i=>touched.has(i)).length});
 const groups={partial:active.filter(r=>r.kind==='partial'),full:active.filter(r=>r.kind==='full')};
 console.log(dir,{policy,timestampQuery,nonMonotonic:rejected.length,total:rows.length,active:active.length,hidden:active.filter(r=>r.hidden).length});
 for(const [kind,events] of Object.entries(groups)){
  if(!events.length)continue;
  const metrics=kind==='full'?['fullCpuMs','queueMs']:['shiftCpuMs','stripsCpuMs','mipCpuMs','shiftGpuMs','stripsGpuMs','mipGpuMs','queueMs'];
  console.log(kind,events.length);
  console.table(metrics.map(metric=>{
   const a=events.filter(e=>!metric.endsWith('GpuMs')||e.timing==='read').map(e=>e[metric]).filter(x=>x!==null).sort((a,b)=>a-b);
   assert.ok(a.every(x=>Number.isFinite(x)&&x>=0));
   const q=f=>a.length?+a[Math.ceil(a.length*f)-1].toFixed(4):null;
   return {metric,valid:a.length,median:q(.5),p95:q(.95),max:q(1)};
  }));
 }
}
