// Feed real post-grid arrivals and measured pressure into each archived
// scheduler. Replaying only the admission boundary omits wall-clock timers,
// subsequent worker feedback and GPU work. Count discrepancies explicitly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {archivedBudget,replay} from './m5-trace-replay.mjs';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

const dir=process.argv[2];
assert.ok(dir,'Supply a regional replay directory built with --capture');
const {system,results,errors}=JSON.parse(readFileSync(join(dir,'results.json')));
assert.ok(system.revision.capture&&system.profile==='standard');
assert.deepEqual(errors,[]);
const data=readFileSync(join(dir,'trace.ndjson'),'utf8');
const batches=data.trim().split('\n').map(line=>JSON.parse(line));
assert.equal(batches.length,results.length);
const frames=batches.flat();
assert.ok(frames.length>0);
for(const [index,row] of frames.entries()){
 assert.equal(row.frame,index+1);
 assert.ok(Number.isInteger(row.uploads)&&row.uploads>=0);
}
const hash=createHash('sha256').update(data).digest('hex');
console.log(system.revision,'trace SHA256',hash);
const measurements=[];
let previous;
for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','83494d8','f1b2437','5279051','051ea82','candidate']){
 const create=rev==='candidate'?createFlightFrameBudget:await archivedBudget(rev);
 const {metrics,loads}=await replay(create,frames);
 if(rev==='candidate')assert.deepEqual((await replay(create,frames)).metrics,metrics);
 else if(previous&&rev!=='47449b1')assert.deepEqual(metrics,previous);
 previous=metrics;
 const different=frames.reduce((count,row,i)=>count+Number(loads[i]!==row.uploads),0);
 measurements.push({rev,...metrics,different});
}
console.table(measurements.map(({orderHash,...other})=>other));
console.log('Order digests',measurements[0].orderHash,measurements.at(-1).orderHash);

// M4 and later captures with the additional renderer probe carry a cumulative
// count after submission. The first row can include startup allocations.
if(frames[0].bind){
 const atlas=results.at(-1).atlas;
 console.log('Final atlas totals (including startup)',{baseMiB:atlas.uploadedBytes/1048576,
  full:atlas.full,partial:atlas.partial,hidden:atlas.hidden??0,shiftCopies:atlas.shiftCopies});
 const groups=new Map();
 for(let i=1;i<frames.length;i++){
  const {bind,bytes,cpuMs}=frames[i],prev=frames[i-1];
  const uploads=bytes-prev.bytes;
  const resets=bind.resets-prev.bind.resets;
  const creations=bind.retiredCreations+bind.createdSinceReset-
   (prev.bind.retiredCreations+prev.bind.createdSinceReset);
  assert.ok(uploads>=0&&creations>=0&&resets>=0);
  const label=(uploads?'upload':'no upload')+(resets?' + reset':'');
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push({cpuMs,creations,uploads,reserved:frames[i].uploads>0});
 }
 console.table([...groups].map(([event,rows])=>{
  rows.sort((a,b)=>a.cpuMs-b.cpuMs);
  const sum=key=>rows.reduce((n,row)=>n+row[key],0);
  return {event,count:rows.length,p50:rows[Math.ceil(rows.length*.5)-1].cpuMs,
   p95:rows[Math.ceil(rows.length*.95)-1].cpuMs,
   unreservedUploads:rows.filter(r=>r.uploads&&!r.reserved).length,
   p99:rows[Math.ceil(rows.length*.99)-1].cpuMs,max:rows.at(-1).cpuMs,
   over14:rows.filter(r=>r.cpuMs>14).length,creations:sum('creations'),baseMiB:sum('uploads')/1048576};
 }));
}
