// Paired points include any jobs still in flight after the fixed settle time.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import route from '../benchmarks/regional.json' with {type:'json'};

const dirs=process.argv.slice(2);
assert.equal(new Set(dirs).size,3,'Provide distinct M0, M1 and M2 regional replay directories');
assert.equal(dirs.length,3);
const mib=bytes=>+(bytes/1048576).toFixed(2);
let context;
const table=dirs.map((dir,i)=>{
 const {system:{outDir,...system},weather,route:actual,results,errors}=JSON.parse(readFileSync(join(dir,'results.json')));
 assert.deepEqual(actual,route);
 context??={system,weather};
 assert.deepEqual({system,weather},context);
 assert.deepEqual(errors,[]);
 assert.equal(results.length,2*route.laps);
 for(const [index,row] of results.entries()){
  assert.equal(row.leg,index%2);
  assert.equal(row.lap,Math.floor(index/2));
  assert.ok(Math.abs(row.gaps.length-route.framesPerLeg)<=1);
  assert.ok(row.gaps.every(g=>Number.isFinite(g)&&g>0));
  assert.ok(row.stream.decodedBytes<=48*1048576);
  if(i===2){
   const a=row.atlas;
   assert.equal(a.created-a.released,a.liveAtlases);
   if(system.profile==='standard'){
    assert.equal(a.liveAtlases,7);
    assert.equal(a.atlasBytes,680*256*256*4);
   }
  }
 }
 const gaps=results.flatMap(r=>r.gaps).sort((a,b)=>a-b);
 const final=results.at(-1),returns=results.filter(r=>r.leg===1);
 assert.ok(final.stream.evictions>results[0].stream.evictions);
 assert.ok(final.atlas.partial>results[0].atlas.partial);
 return {build:'M'+i,fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(2),
  p99:+gaps[Math.ceil(.99*gaps.length)-1].toFixed(2),
  'return heap MiB':returns.map(r=>mib(r.heap.usedSize)).join(' / '),
  'return backing MiB':returns.map(r=>mib(r.heap.backingStorageSize)).join(' / '),
  'final detail MiB':mib(final.stream.heightBytes),
  'final active':final.stream.active,evictions:final.stream.evictions,partial:final.atlas.partial};
});
console.table(table);
