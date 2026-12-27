// Run separately from browser captures. Never write to any baseline.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {inventory,replay} from './m66-baseline.mjs';
import {signature} from './m35-signature.mjs';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const reference=read('benchmarks/m66.json');
const label=process.argv[2];
if(label)assert.match(label,/^[a-z0-9-]+$/);
assert.notEqual(label,'frozen','Use an independent capture for comparison');
const current={...inventory(),air:replay()};
for(const key of ['source','assets','shared','air']){
 const a=reference[key],b=current[key];
 const changes=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(name=>!isDeepStrictEqual(a[name],b[name]));
 if(changes.length){
  console.warn(key,'review changes in',changes.join(', '));
  if(key!=='shared')process.exitCode=1;
 }else console.log(key,Object.keys(a).length,'matched');
}

const root='tmp/m66-freeze';
const candidate=label&&read(root+'/'+label+'/views.json');
for(const [name,ref] of Object.entries(reference.visual.views)){
 const path=root+'/frozen/'+name+'.png';
 if(existsSync(path))assert.deepEqual(signature(readFileSync(path)),{sha256:ref.sha256,patches:ref.patches},name+' local reference changed');
 if(!candidate)continue;
 const view=candidate.views[name];
 for(const key of ['pose','settings','renderer','profile','lods','grid','failed'])
  assert.deepEqual(view[key],ref[key],name+' '+key);
 const actual=signature(readFileSync(root+'/'+label+'/'+name+'.png'));
 assert.equal(actual.sha256,view.sha256,name+' capture and metadata disagree');
 const a=Buffer.from(ref.patches,'base64'),b=Buffer.from(actual.patches,'base64');
 assert.equal(a.length,b.length);
 const deltas=Array.from(a,(v,i)=>Math.abs(v-b[i])).sort((x,y)=>x-y);
 const mean=deltas.reduce((s,n)=>s+n,0)/deltas.length,p95=deltas[Math.floor(.95*deltas.length)];
 console.log(name,candidate.browser,{mean,p95});
 if(mean>3||p95>10)process.exitCode=1;
}
if(!candidate)console.log('No new visual comparison requested. Supply a capture label to compare.');
