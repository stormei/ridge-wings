// Exercise the serialized browser callback in the same standalone form
// used by Playwright, without touching the host process clocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {continuousMotion} from '../scripts/regional-continuous.mjs';

function replay(interrupt){
 const turns=[],samples=[],callbacks=[];
 let now=0,offset=0,remaining=0,visibilityChanged;
 const game={
  dataset:{renderer:'webgpu',terrainStream:'{}',terrainAtlas:'{}',foundation:'{}',frameBudget:'{}'},
  readTerrainActivity:()=>({}),
  flightViewTrack:{
   load(rows){remaining=rows.length;turns.push(now);},
   play(){},
   get playing(){return remaining>0;}
  }
 };
 const recorded=Promise.withResolvers();
 const context={
  document:{
   hidden:false,querySelector:()=>game,
   addEventListener(name,fn){visibilityChanged=fn;},
   removeEventListener(){visibilityChanged=null;}
  },
  window:{saveCheckpoint(row){
   samples.push(row);
   // Do not acknowledge the first save until the return is complete.
   if(samples.length===2)recorded.resolve();
   return recorded.promise;
  }},
  Date:{now:()=>now+offset},performance:{now:()=>now},requestAnimationFrame:f=>callbacks.push(f)
 };
 const run=runInNewContext('('+continuousMotion.toString()+')',context);
 const done=run({legs:[[1,2,3],[4,5,6]],minMotionMs:1});
 callbacks.shift()(0);
 for(let i=1;i<=6&&callbacks.length;i++){
  now+=20;
  remaining--;
  if(i===4){
   if(interrupt==='visibility')visibilityChanged();
   if(interrupt==='suspension')offset=5000;
   if(interrupt==='skew')offset=501;
  }
  callbacks.shift()(now);
 }
 return {done,samples,turns};
}

test('browser callback counts the turn gap while the previous save is pending',async()=>{
 const {done,turns,samples}=replay();
 assert.deepEqual(turns,[0,60]);
 assert.equal(samples.length,2);
 await done;
 assert.deepEqual(samples.map(r=>[r.lap,r.leg,r.gaps.length,r.motionMs,r.wallMs,r.elapsedMs]),
  [[0,0,3,60,60,60],[0,1,3,120,120,120]]);
});

test('browser callback rejects transient visibility changes, wall suspension and clock skew',async()=>{
 for(const cause of ['visibility','suspension','skew']){
  const {done,samples}=replay(cause);
  await assert.rejects(done,/hidden|Clocks diverged/);
  assert.equal(samples.length,1);
 }
});
