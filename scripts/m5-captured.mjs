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
for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','candidate']){
 const create=rev==='candidate'?createFlightFrameBudget:await archivedBudget(rev);
 const {metrics,loads}=await replay(create,frames);
 if(rev==='candidate')assert.deepEqual((await replay(create,frames)).metrics,metrics);
 else if(previous)assert.deepEqual(metrics,previous);
 previous=metrics;
 const different=frames.reduce((count,row,i)=>count+Number(loads[i]!==row.uploads),0);
 measurements.push({rev,...metrics,different});
}
console.table(measurements.map(({orderHash,...other})=>other));
console.log('Order digests',measurements[0].orderHash,measurements.at(-1).orderHash);
