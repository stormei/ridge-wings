import test from 'node:test';
import assert from 'node:assert/strict';
import {primeDeparture} from '../src/scenery/terrain/terrain-departure.js';

const plan=()=>[18,17,16,15,14,13,12].map(zoom=>({
 zoom,mesh:[18,16,15,12].includes(zoom)?{}:null,preview:zoom===18,
 checkMs:800,lastCheck:0
}));
const complete=r=>{r.preview=false;r.mesh={};};
test('briefing fills only absent and preview layers, near and wide in parallel',async()=>{
 const active=new Set(),layers=plan();
 const stats=await primeDeparture(layers,async r=>{
  const lane=r.zoom>14?'near':'wide';
  assert.equal(active.has(lane),false);
  active.add(lane);
  await Promise.resolve();
  complete(r);
  active.delete(lane);
 },()=>false);
 assert.deepEqual(stats.requested,[18,14,17,13]);
 assert.deepEqual(stats.resident,stats.requested);
 assert.equal(stats.timedOut,false);
 assert.ok(layers.every(r=>r.mesh&&!r.preview));
});
test('late worker retains ownership, deadline prevents another request',async()=>{
 let release;
 const slow=new Promise(resolve=>{release=resolve;});
 const stats=await primeDeparture(plan(),async r=>{await slow;complete(r);},()=>false,2);
 assert.equal(stats.timedOut,true);
 assert.deepEqual(stats.requested,[18,14]);
 release();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(stats.requested,[18,14]);
 assert.deepEqual(stats.resident,[]);
});
test('cancellation, unavailable native image and a busy lane preserve normal retries',async()=>{
 const stopped=await primeDeparture(plan(),()=>assert.fail(),()=>true);
 assert.deepEqual(stopped.requested,[]);
 const layers=plan();layers[4].loading=true;
 const stats=await primeDeparture(layers,()=>{},()=>false);
 assert.deepEqual(stats.requested,[18]);
 assert.equal(layers[0].preview,true);
 assert.deepEqual(stats.resident,[]);
});
