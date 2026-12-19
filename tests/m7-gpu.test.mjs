import assert from 'node:assert/strict';
import test from 'node:test';
import {createTerrainLatency} from '../src/rendering/babylon/terrain-latency.js';

const source={version:3,image:{width:256,height:256}},region={width:128,height:256};
function fixture({feature=true,failure=-1,time=[0n,2n,5n,6n,10n]}={}){
 let now=0;
 const canvas={},events=[],dispatches=[],gate=Promise.withResolvers();
 const encoder={
  beginComputePass({timestampWrites:{beginningOfPassWriteIndex:i}}){
   if(i===failure)throw Error('marker');
   events.push(i);
   return {setPipeline(p){assert.equal(p,device);},dispatchWorkgroups(n){dispatches.push(n);},end(){}};
  },
  resolveQuerySet(q,start,count){events.push('resolve '+count);},
  copyBufferToBuffer(){},finish(){return this;}
 };
 const resource=()=>({destroy(){events.push('destroy');}});
 const device={
  features:new Set(feature?['timestamp-query']:[]),
  createComputePipeline:()=>device,createShaderModule:()=>({}),
  createQuerySet:resource,
  createBuffer:()=>({...resource(),mapAsync:async()=>{},unmap(){},
   getMappedRange:()=>BigUint64Array.from(time,t=>t*1000000n).buffer}),
  createCommandEncoder:()=>encoder,
  queue:{submit(){events.push('submit');},onSubmittedWorkDone:()=>gate.promise}
 };
 const engine={_device:device,frameId:12,getRenderingCanvas:()=>canvas,
  generateMipmaps(){events.push('normal');},
  _generateMipmaps(texture,e){assert.equal(e,encoder);events.push('isolated');}
 };
 const api=createTerrainLatency(engine,true,()=>now);
 function run(){
  const s=api.begin(source,region,true);
  s.shift(encoder);
  s.shifted(encoder);
  now=1;
  s.submitted();
  now=4;
  s.stripsDone();
  s.mips({});
  const pending=s.finish();
  now=9;
  return pending;
 }
 return {api,gate,canvas,events,run,device,dispatches};
}

test('timestamp capture measures each span with independent queue completion',async()=>{
 const {api,run,events,gate,canvas,dispatches}=fixture();
 const pending=run();
 assert.equal(canvas.atlasLatency.snapshot().pending,1);
 gate.resolve();
 await pending;
 assert.deepEqual(dispatches,[1,1,1,1,1]);
 assert.deepEqual(events,[0,1,2,3,'isolated',4,'submit','resolve 5','submit','destroy','destroy','destroy']);
 assert.deepEqual(api.snapshot().rows[0],{frame:12,startMs:0,version:3,width:256,bytes:131072,kind:'partial',
  hidden:true,shiftCpuMs:1,stripsCpuMs:3,mipCpuMs:0,fullCpuMs:null,queueMs:5,
  shiftGpuMs:2,stripsGpuMs:3,mipGpuMs:4,timing:'read',timestampsNs:['0','2000000','5000000','6000000','10000000']});
 api.dispose();
 assert.equal(canvas.atlasLatency,undefined);
});

test('absent or quantized timestamps never imply zero GPU work',async()=>{
 for(const [settings,status] of [[{feature:false},'unsupported'],[{time:[2n,2n,1n,3n,3n]},'decreasing'],
  [{time:Array(5).fill(0n)},'zero'],[{time:Array(5).fill(2n)},'equal']]){
  const {api,run,events,gate}=fixture(settings);
  gate.resolve();
  await run();
  const [row]=api.snapshot().rows;
  for(const key of ['shiftGpuMs','stripsGpuMs','mipGpuMs'])assert.equal(row[key],null);
  assert.equal(row.queueMs,5);
  assert.equal(row.timing,status);
  if(settings.feature===false)assert.deepEqual(events,['normal']);
 }
});

test('marker failures restore ordinary mip encoding and release resources',async()=>{
 for(let failure=0;failure<5;failure++){
  const {api,run,events,gate}=fixture({failure});
  gate.resolve();
  await run();
  assert.equal(api.snapshot().failed,1);
  assert.ok(events.includes('normal'));
  assert.equal(events.filter(e=>e==='destroy').length,3);
 }
});

test('opt-in only, bounded pending work, completion history and clean disposal',async()=>{
 assert.equal(createTerrainLatency({},false),null);
 const {api,gate}=fixture();
 const pending=Array.from({length:8},()=>api.begin(source,null).finish());
 assert.equal(api.begin(source,null),null);
 assert.equal(api.snapshot().dropped,1);
 gate.resolve();
 await Promise.all(pending);
 for(let i=0;i<510;i++)await api.begin(source,null).finish();
 assert.equal(api.snapshot().rows.length,512);
 const other=fixture();
 const result=other.run();
 other.api.dispose();
 other.gate.reject(Error('device lost'));
 await result;
 assert.equal(other.api.snapshot().pending,0);
 assert.deepEqual(other.api.snapshot().rows,[]);
});
