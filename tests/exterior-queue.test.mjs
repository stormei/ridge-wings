import test from 'node:test';
import assert from 'node:assert/strict';
import {exteriorSubmission} from '../src/rendering/babylon/as33-temporal.js';
import {trialSuffix,flightEvidence} from '../scripts/terrain-flight.mjs';

test('submit completed scenery only during exterior rendering, release per-view observer',()=>{
 const events=new Set();
 const target={onAfterUnbindObservable:{add(fn){events.add(fn);return fn;},remove(fn){events.delete(fn);}}};
 const state={visible:false,enabled:false},canvas={},parts=new Set([{}]);
 let calls=0;
 const engine={isWebGPU:false,flushFramebuffer(){calls++;}};
 const unbind=()=>events.forEach(f=>f());
 assert.equal(exteriorSubmission(engine,target,state,canvas,parts),undefined);
 assert.equal(events.size,0);
 engine.isWebGPU=true;
 const stop=exteriorSubmission(engine,target,state,canvas,parts);
 unbind();
 state.visible=true;
 state.enabled=true;
 unbind();
 assert.equal(calls,0);
 state.enabled=false;
 parts.clear();
 unbind();
 assert.equal(calls,0);
 parts.add({});
 unbind();
 assert.equal(calls,1);
 assert.equal(canvas.exteriorQueue.submissions,1);
 const replace=exteriorSubmission(engine,target,state,canvas,parts);
 stop();
 unbind();
 assert.equal(calls,2);
 assert.equal(canvas.exteriorQueue.submissions,1);
 replace();
 assert.equal(canvas.exteriorQueue,undefined);
 assert.equal(events.size,0);
});

test('runner checks each scheduling experiment independently of terrain options',async()=>{
 const args=['--probe-bands','--exterior-queue'];
 assert.equal(trialSuffix(args),'&probeBands=1&exteriorQueue=1');
 const report={trial:null,exteriorQueue:{submissions:1},bands:{left:1,right:1}};
 const page={evaluate:async()=>report};
 assert.equal(await flightEvidence(page,args),report);
 await assert.rejects(flightEvidence(page,['--probe-bands']),/exterior queue/);
 await assert.rejects(flightEvidence(page,['--exterior-queue']),/probe band/);
});
