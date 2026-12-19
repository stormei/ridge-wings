// Deterministic timestamp units, missing/failed instrumentation, lifetime.
// This checks the readback implementation. Only a browser measures hardware.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {createTerrainLatency}=await import(pathToFileURL(resolve('src/rendering/babylon/terrain-latency.js')));

const source={image:{width:2048,height:2048},version:11},region={width:1792,height:2048};
async function sample({supported=true,mode='',mips=true}={}){
 const canvas={},indices=[],values=new BigUint64Array([2n**60n,2n**60n+200000n,
  2n**60n+900000n,2n**60n+1000000n,2n**60n+2250000n]);
 if(mode==='zero')values.fill(0n);
 const maps=Promise.withResolvers(),queue=Promise.withResolvers();
 let live=0,now=3.25,mipCalls=0;
 const resource=()=>{live++;return {destroy(){live--;}};};
 const encoder={
  beginComputePass({timestampWrites:w}){
   indices.push(w.beginningOfPassWriteIndex);
   return {end(){}};
  },
  resolveQuerySet(query,start,count){
   assert.equal(start,0);assert.equal(count,mips?5:3);
  },
  copyBufferToBuffer(){},finish(){return {};}
 };
 const device={
  features:new Set(supported?['timestamp-query']:[]),
  createCommandEncoder:()=>encoder,
  createQuerySet:resource,
  createBuffer(){
   if(mode==='allocation')throw Error('Query allocation failure');
   return {...resource(),mapAsync:()=>maps.promise,getMappedRange:()=>values.buffer,unmap(){}};
  },
  queue:{submit(){},onSubmittedWorkDone:()=>queue.promise}
 };
 const mip=()=>{now+=.75;mipCalls++;};
 const engine={_device:device,frameId:43,getRenderingCanvas:()=>canvas,
  generateMipmaps:mip,_generateMipmaps(internal,e){assert.equal(e,encoder);mip();}};
 assert.equal(createTerrainLatency(engine,false),null);
 assert.equal(canvas.atlasLatency,undefined);
 const timer=createTerrainLatency(engine,true,()=>now);
 const part=timer.begin(source,region);
 part.shift(encoder);
 now+=.25;part.shifted(encoder);part.submitted();
 now+=.5;part.stripsDone();
 if(mips)part.mips({});
 const done=part.finish();
 assert.equal(timer.snapshot().pending,1);
 if(mode==='dispose')timer.dispose();
 if(mode==='map')maps.reject(Error('map rejected'));
 else maps.resolve();
 now+=3;
 if(mode==='queue')queue.reject(Error('queue rejected'));
 else queue.resolve();
 await done;
 const {rows,failed,pending}=timer.snapshot();
 assert.equal(live,0);
 assert.equal(pending,0);
 assert.equal(mipCalls,Number(mips));
 timer.dispose();
 assert.equal(canvas.atlasLatency,undefined);
 if(mode==='dispose')return assert.equal(rows.length,0);
 assert.equal(rows.length,1);
 const r=rows[0];
 assert.equal(r.bytes,2**21);
 assert.equal(r.frame,43);
 assert.equal(r.queueMs,mode==='queue'?null:3);
 assert.equal(r.shiftCpuMs,.25);
 assert.equal(r.stripsCpuMs,.5);
 assert.equal(r.mipCpuMs,mips?.75:null);
 assert.equal(failed,['queue','map','allocation'].includes(mode)?1:0);
 const valid=supported&&!['zero','allocation','map'].includes(mode);
 assert.equal(r.shiftGpuMs,valid?.2:null);
 assert.equal(r.stripsGpuMs,valid?.7:null);
 assert.equal(r.mipGpuMs,valid&&mips?1.25:null);
 if(supported&&mode!=='allocation')assert.deepEqual(indices,mips?[0,1,2,3,4]:[0,1,2]);
}
for(const options of [{},{supported:false},{mips:false},...['zero','map','queue','allocation','dispose'].map(mode=>({mode}))]){
 await sample(options);
}
const timer=createTerrainLatency({_device:{queue:{onSubmittedWorkDone:()=>Promise.resolve()}},getRenderingCanvas:()=>({})},true);
for(let i=0;i<520;i++)await timer.begin({...source,version:i},null).finish();
const slots=Array.from({length:8},()=>timer.begin(source,null));
assert.equal(timer.begin(source,null),null);
const {dropped,pending,rows}=timer.snapshot();
assert.equal(dropped,1);
assert.equal(pending,8);
assert.equal(rows.length,512);
assert.equal(rows[0].version,8);
assert.equal(rows.at(-1).version,519);
assert.ok(rows.every(r=>r.fullCpuMs>=0&&r.shiftGpuMs===null&&r.queueMs>=0));
for(const slot of slots)slot.cancel();
assert.equal(timer.snapshot().pending,0);
timer.dispose();
assert.equal(timer.begin(source,null),null);
console.log('Timestamp units and stage checks passed. Eight partial cases and 520 full rows. Backpressure and disposal verified.');
