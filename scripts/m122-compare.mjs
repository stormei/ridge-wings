// Pool callback intervals, retain per-flight coverage to expose startup variance.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const labels=process.argv.slice(2);
assert.ok(labels.length>=2&&labels.length%2===0,'Supply equal groups of baseline and candidate flight directories');
async function summarize(group){
 const gaps=[],runs=[];
 for(const dir of group){
  const f=JSON.parse(await readFile(dir+'/flight.json','utf8'));
  assert.equal(f.renderer,'webgpu');
  assert.deepEqual(f.errors,[]);
  assert.ok(f.samples.at(-1).ms>=16000&&f.gaps.length>0);
  const {samples:s}=f;
  gaps.push(...f.gaps);
  runs.push({dir,intervals:f.gaps.length,over25:f.gaps.filter(g=>g>25).length,
   over50:f.gaps.filter(g=>g>50).length,metres:Math.round(Math.hypot(s.at(-1).x-s[0].x,s.at(-1).z-s[0].z)),
   visible:[0,8,16,32].map(i=>s[i].visible),world:f.budget?.world});
 }
 gaps.sort((a,b)=>a-b);
 const percentile=p=>+gaps[Math.ceil(p*gaps.length)-1].toFixed(1);
 return {intervals:gaps.length,median:percentile(.5),p95:percentile(.95),p99:percentile(.99),
  over25:gaps.filter(g=>g>25).length,over50:gaps.filter(g=>g>50).length,runs};
}
console.log(JSON.stringify({baseline:await summarize(labels.slice(0,labels.length/2)),
 candidate:await summarize(labels.slice(labels.length/2))},null,2));
