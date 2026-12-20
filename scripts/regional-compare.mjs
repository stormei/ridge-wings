// Normal runs sample after a fixed delay. Local runs require idle queues.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import standard from '../benchmarks/regional.json' with {type:'json'};

const dirs=process.argv.slice(2);
assert.ok(dirs.length>=2&&new Set(dirs).size===dirs.length,'Provide distinct replay directories');
const first=JSON.parse(readFileSync(join(dirs[0],'results.json')));
const offline=!!first.results[0].served;
const soak=offline&&first.route.laps===18;
const firstSoak=soak?Number(first.system.revision.name.slice(1)):0;
if(soak)assert.ok(dirs.length===2&&[3,5].includes(firstSoak),'Provide M3 M4 or M5 M6 soak directories');
else assert.ok([3,4,5,6,7,8,9,10,11].includes(dirs.length),'Provide M0 M1 M2 [M3 [M4 [M5 [M6 [M7 [M8 [M9 [M10]]]]]]]] directories');
const route=offline?{...standard,framesPerLeg:120,laps:soak?18:6,settleMs:1500}:standard;
const mib=bytes=>+(bytes/1048576).toFixed(2);
let context;
const table=dirs.map((dir,index)=>{
 const i=soak?index+firstSoak:index;
 const {system:{outDir,revision,...system},weather,route:actual,results,errors}=JSON.parse(readFileSync(join(dir,'results.json')));
 if(offline){
  assert.equal(revision.name,'m'+i);
  if(i<3)assert.ok(revision.sha.startsWith(['6643ec5','ff52a29','dbe41e0'][i]));
  if(i===9)assert.match(revision.sha,/^(ff743a1|fef6852|051ea82)/);
  if(i===8)assert.match(revision.sha,/^(50a96fb|9dc01f7|5279051)/);
  if(i===7)assert.match(revision.sha,/^(fbaa55c|f1b2437|4ce9569)/);
  if(i===6)assert.match(revision.sha,/^(de7fa8b|83494d8)/);
  if(i===5)assert.match(revision.sha,/^(a200065|47449b1)/);
  if(i===4)assert.match(revision.sha,/^(8ad9519|2dca4e0)/);
  if(i===3)assert.match(revision.sha,/^(0cf061e|e33b2bb)/);
 }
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
  assert.equal(!!row.served,offline);
  if(offline){
   assert.ok(row.served.photo&&row.served.height);
   assert.ok(row.workers.length&&row.workers.every(w=>Number.isFinite(w.usedSize)&&w.usedSize>0));
   assert.ok(Number.isFinite(row.storage.usage));
   assert.equal(row.stream.fallbackTiles,0);
   if(i>=1)assert.equal(row.stream.failed,0);
   if(i>=3)assert.equal(row.stream.closed,row.stream.evictions);
   if(i>=4){
    assert.equal(row.stream.loadingRings,0);
    assert.equal(row.stream.blends,0);
   }
   assert.ok(!row.stream.active&&!row.stream.pending&&!row.stream.heightUpdates&&!row.stream.heightRequests);
  }
  if(i>=2){
   const a=row.atlas;
   assert.equal(a.created-a.released,a.liveAtlases);
   if(system.profile==='standard'){
    assert.equal(a.liveAtlases,7);
    assert.equal(a.atlasBytes,680*256*256*4);
   }
  }
 }
 if(soak){
  assert.ok(results.every((r,n)=>r.elapsedMs>(results[n-1]?.elapsedMs??0)));
  const census=lap=>JSON.parse(readFileSync(join(dir,'heap-'+lap+'.json')));
  const before=new Map(census(0).map(row=>[row.label,row]));
  const growth=census(route.laps-1).map(({label,bytes,count})=>({
   label,MiB:mib(bytes-(before.get(label)?.bytes??0)),count:count-(before.get(label)?.count??0)
  })).sort((a,b)=>b.MiB-a.MiB);
  console.log('M'+i,'largest increases in shallow size');
  console.table(growth.slice(0,8));
 }
 const gaps=results.flatMap(r=>r.gaps).sort((a,b)=>a-b);
 const final=results.at(-1),returns=results.filter(r=>r.leg===1);
 assert.ok(final.stream.evictions>results[0].stream.evictions);
 assert.ok(final.atlas.partial>results[0].atlas.partial);
 const pair=fn=>[returns[0],final].map(r=>mib(fn(r))).join(' → ');
 if(soak)return {build:'M'+i,seconds:Math.round(final.elapsedMs/1000),
  'page MiB':pair(r=>r.heap.usedSize),'backing MiB':pair(r=>r.heap.backingStorageSize),
  'storage MiB':pair(r=>r.storage.usage),'worker MiB':pair(r=>r.workers.reduce((n,w)=>n+w.usedSize,0)),
  'photo responses':final.served.photo,evictions:final.stream.evictions,closed:final.stream.closed};
 return {build:'M'+i,fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(2),
  p99:+gaps[Math.ceil(.99*gaps.length)-1].toFixed(2),
  'return heap MiB':returns.map(r=>mib(r.heap.usedSize)).join(' / '),
  'return backing MiB':returns.map(r=>mib(r.heap.backingStorageSize)).join(' / '),
  'final detail MiB':mib(final.stream.heightBytes),
  ...(offline?{'storage MiB':mib(final.storage.usage),
   'workers MiB':mib(final.workers.reduce((sum,w)=>sum+w.usedSize,0))}:{}),
  'final active':final.stream.active,closed:final.stream.closed,evictions:final.stream.evictions,partial:final.atlas.partial};
});
console.table(table);
