import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {signature} from './m35-signature.mjs';

const label=process.argv[2]??'current';
assert.match(label,/^[a-z0-9-]+$/);
const baseline=JSON.parse(readFileSync('benchmarks/m35-forest.json'));
for(const [mode,ref] of Object.entries(baseline.views)){
  const path='tmp/m35/'+label+'/'+mode;
  const sample=JSON.parse(readFileSync(path+'.json'));
  assert.equal(sample.mode,mode);
  assert.equal(sample.control,false);
  const local='tmp/m35/reference/'+mode+'.png';
  if(existsSync(local))assert.deepEqual(signature(readFileSync(local)),{sha256:ref.sha256,patches:ref.patches});
  const a=Buffer.from(ref.patches,'base64');
  const b=Buffer.from(signature(readFileSync(path+'.png')).patches,'base64');
  assert.equal(a.length,b.length);
  const changes=Array.from(a,(v,i)=>Math.abs(v-b[i])).sort((x,y)=>x-y);
  const mean=changes.reduce((sum,v)=>sum+v,0)/changes.length;
  const p95=changes[Math.floor(changes.length*.95)];
  const [start,min,max]=sample.instances;
  const checks={
    appearance:mean<=3&&p95<=10,
    instances:Math.abs(start/ref.instances[0]-1)<=.02&&min>=start*.99&&max<=start*1.01,
    triangles:Math.abs(sample.triangles/ref.triangles-1)<=.03,
    motion:Math.abs(sample.moving.frames-180)<=1&&sample.moving.minRatio>=.98,
    frame:sample.frameMs[0]<=ref.frameMs[0]*1.10&&sample.frameMs[1]<=ref.frameMs[1]*1.20,
    refresh:sample.refreshMs[1]<=ref.refreshMs[1]*1.15
  };
  console.log(mode,sample.browser,{mean,p95,frameMs:sample.frameMs,refreshMs:sample.refreshMs,checks});
  if(Object.values(checks).includes(false))process.exitCode=1;
}
