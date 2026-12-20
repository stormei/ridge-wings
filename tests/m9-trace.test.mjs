import {strict as assert} from 'node:assert';
import {EventEmitter} from 'node:events';
import {test} from 'node:test';
import {alignGC,correlate,startTrace} from '../scripts/m9-trace.mjs';

const mark={name:'flightline-m9-stop',ts:5000000,pid:7,tid:2};
const gc={...mark,name:'V8.GCScavenger',ph:'X',ts:4990300,dur:6000};
test('trace anchors Chrome GC to the renderer clock without background or worker phases',()=>{
 const rows=alignGC([mark,gc,{...gc,pid:1},{...gc,tid:3},{...gc,ph:'B'},{...gc,name:'V8.Compile'}],200);
 assert.deepEqual(rows,[{at:190.3,ms:6,type:'gc',name:'V8.GCScavenger'}]);
 assert.throws(()=>alignGC([gc],200),/anchor/);
});

test('half-open boundaries, nested intervals and point deliveries are counted once per RAF',()=>{
 const results=[{gaps:[20,50],motionMs:70},{gaps:[60],motionMs:130}];
 const events=[
  {type:'task',at:149,ms:60},{type:'draw',at:151,ms:36},
  {type:'gc',at:165,ms:6},{type:'gc',at:170,ms:1},{type:'gc',at:171,ms:5},
  {type:'worker',at:170,ms:0},{type:'worker',at:172,ms:0},
  {type:'resetWindow',at:5,ms:200},{type:'reset',at:170,ms:0},
  {type:'queue',at:120,ms:50},{type:'worker',at:230,ms:0}
 ];
 const report=correlate(results,{first:100,events});
 assert.equal(report.over20,2);
 assert.equal(report.over50,1);
 assert.deepEqual(report.exposures.gc,{frames:2,over20:2,over50:1});
 assert.deepEqual(report.exposures.queue,{frames:1,over20:1,over50:0});
 assert.equal(report.exposures.resetWindow.frames,3);
 assert.equal(report.slow[0].index,2);
 assert.equal(report.slow[0].workers,2);
 assert.equal(report.counts.worker,2);
 assert.ok(report.slow[0].signals.includes('reset'));
 assert.ok(!report.slow[0].signals.includes('queue'));
 assert.throws(()=>correlate(results,{first:NaN,events}),/first/);
 assert.throws(()=>correlate([{gaps:[20],motionMs:50}],{first:1,events}),/mismatch/);
});

test('bounded detail retains totals and explicit omission count',()=>{
 const gaps=Array(515).fill(51);
 const r=correlate([{gaps,motionMs:gaps.length*51}],{first:0,events:[]});
 assert.equal(r.over50,515);
 assert.equal(r.omitted,3);
 assert.equal(r.slow.length,512);
});

test('CDP drains trace before releasing listeners',async()=>{
 const cdp=new EventEmitter();
 cdp.send=async name=>{
  if(name==='Tracing.end'){
   cdp.emit('Tracing.dataCollected',{value:[mark,gc]});
   cdp.emit('Tracing.tracingComplete',{dataLossOccurred:false});
  }
 };
 const page={addInitScript:async()=>{},evaluate:async()=>({first:100,anchor:200,events:[]})};
 const stop=await startTrace(page,cdp);
 const report=await stop([{gaps:[100],motionMs:100}]);
 assert.equal(report.counts.gc,1);
 assert.equal(report.startMarker,false);
 assert.deepEqual(cdp.eventNames(),[]);
});

test('CDP tracing ends even if the page stops responding',async()=>{
 const cdp=new EventEmitter(),calls=[];
 cdp.send=async name=>calls.push(name);
 const page={addInitScript:async()=>{},evaluate:async()=>{throw Error('page closed');}};
 const stop=await startTrace(page,cdp);
 await assert.rejects(stop([]),/page closed/);
 assert.deepEqual(calls,['Tracing.start','Tracing.end']);
 assert.deepEqual(cdp.eventNames(),[]);
});
