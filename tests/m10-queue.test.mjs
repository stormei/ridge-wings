import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {EventEmitter} from 'node:events';
import {startTrace} from '../scripts/m9-trace.mjs';

test('diagnostic probes keep a short completion, a delayed fence and a pending sample separate',async()=>{
 let now=0,next,channel,closed=0;
 const promises=[];
 class GPUQueue{
  submit(){return 42;}
  onSubmittedWorkDone(){
   const promise=Promise.withResolvers();
   promises.push(promise);
   return promise.promise;
  }
 }
 const original=GPUQueue.prototype.submit,queue=new GPUQueue();
 const window={Worker:class{},m9First:0};
 const context={window,document:{querySelector:()=>null},GPUQueue,AbortController,
  performance:{now:()=>now,mark:()=>({startTime:now})},
  MessageChannel:class{
   constructor(){
    channel=this;
    this.port1={close(){closed++;}};
    this.port2={close(){closed++;},postMessage(){}};
   }
  },
  PerformanceObserver:class{observe(){}disconnect(){}},
  requestAnimationFrame:f=>{next=f;},cancelAnimationFrame(){}};
 const cdp=new EventEmitter();
 cdp.send=async()=>{};
 await startTrace({addInitScript:f=>runInNewContext('('+f+')()',context)},cdp);
 for(let i=0;i<3;i++){
  now=i*20;
  assert.equal(queue.submit(),42);
  next();
  if(i===1){
   now+=2;
   promises[1].resolve();
   await Promise.resolve();
   promises[0].resolve();
   await Promise.resolve();
  }
  now=i*20+5;
  channel.port1.onmessage({data:i});
 }
 const {pairs,events,pending}=window.m9Trace.stop();
 promises[2].resolve();
 await Promise.resolve();
 assert.deepEqual(structuredClone(pairs),[
  {at:0,dispatchMs:5,queueMs:22},{at:20,dispatchMs:5,queueMs:2},{at:40,dispatchMs:5}
 ]);
 assert.equal(events.length,1);
 assert.equal(pending,1);
 assert.equal(closed,2);
 assert.equal(GPUQueue.prototype.submit,original);
});

import {windowStats,analyzeQueue} from '../scripts/m10-queue.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import plan from '../benchmarks/foundation.json' with {type:'json'};

test('a fence can overlap adjacent windows while its request counts only once',()=>{
 const windows=[{start:50,end:150,gaps:[50,50]}];
 const events=[{type:'queue',at:25,ms:50},{type:'task',at:30,ms:60},
  {type:'gc',at:55,ms:5},{type:'draw',at:80,ms:20},{type:'queue',at:100,ms:50}];
 const pairs=[{at:25,dispatchMs:30,queueMs:50},{at:50,dispatchMs:9,queueMs:5},
  {at:100,dispatchMs:20,queueMs:50},{at:122,dispatchMs:17},{at:150,dispatchMs:3,queueMs:40}];
 const w=windowStats(windows,events,pairs);
 assert.equal(w.busyMs,50);
 assert.equal(w.slowQueueCoverageMs,75);
 assert.equal(w.over50,0);
 assert.equal(w.paired.starts,3);
 assert.equal(w.paired.incomplete,1);
 assert.equal(w.paired.queueMinusDispatchMs.median,-4);
 assert.equal(w.paired.bothAtLeast20,1);
 assert.equal(w.paired.queueAtLeast20DispatchBelow20,0);
 assert.equal(windowStats(windows,events).paired,null);
});

function fixture(){
 const results=Array.from({length:6},(_,i)=>({
  renderer:'webgpu',lap:Math.floor(i/2),leg:i%2,gaps:Array(1800).fill(17),
  hidden:false,maxWallGapMs:17,motionMs:(i+1)*1800*17
 }));
 const run={results,errors:[],weather:{...plan.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500},
  system:{profile:'standard',viewport:standard.viewport,revision:{name:'m10',trace:true,capture:false}},
  route:{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:180000},final:{renderer:'webgpu'}};
 const at=(1800+948)*17;
 const trace={startMarker:true,dataLossOccurred:false,dropped:0,droppedGC:0,probes:1,pending:0,
  first:0,last:10800*17,failed:0,frames:10800,over20:0,over50:0,events:[{at,type:'queue',ms:20}],
  pairs:[{at,queueMs:20,dispatchMs:2}]};
 return {run,trace};
}

test('fixed return matching uses six samples on each side and excludes outbound legs',()=>{
 const {run,trace}=fixture();
 const result=analyzeQueue(run,trace);
 assert.equal(result.approach.gaps,18);
 assert.equal(result.approach.paired.queueAtLeast20DispatchBelow20,1);
 assert.equal(result.before.paired.starts,0);
 assert.equal(result.after.paired.starts,0);
});

test('lossy, mismatched, missing and non-trace captures fail closed',()=>{
 const {run,trace}=fixture();
 for(const patch of [{dropped:2},{last:0},{dataLossOccurred:true},{events:[]},{pairs:[]},{startMarker:false}])
  assert.throws(()=>analyzeQueue(run,{...trace,...patch}));
 run.system.revision.trace=false;
 assert.throws(()=>analyzeQueue(run,trace));
});
