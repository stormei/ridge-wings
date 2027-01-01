import assert from 'node:assert/strict';
import test from 'node:test';
import {assessReplay,timeReplay} from '../scripts/lowpass-pacing.mjs';

function baseline(){
 const gaps=Array.from({length:4800},(_,i)=>(Math.round((i+1)*1000/6)-Math.round(i*1000/6))/10);
 return {gaps,sizes:gaps.map(()=>'1280x800 / 1280x800'),renderer:'webgpu',legs:4};
}

test('native replay gates every frame including turnarounds',()=>{
 const r=baseline(),q=assessReplay(r);
 assert.ok(q.passed);
 assert.deepEqual(q.legs.map(v=>v.count),[1200,1200,1200,1200]);
 for(const override of [{hidden:true},{diagnostic:true},{renderer:'software'}])
  assert.equal(assessReplay({...r,...override}).passed,false);
 r.gaps[1200]=60;
 assert.equal(assessReplay(r).checks.maximum,false);
 r.sizes[1199]='1200x750 / 1280x800';
 assert.equal(assessReplay(r).checks.native,false);
 assert.equal(assessReplay({...baseline(),legs:5}).checks.duration,false);
});

test('replay follows wall time and records real callback gaps without skipping a reversal',async t=>{
 let tick=0,start,hidden;
 const positions=[];
 const poses=Array.from({length:601},(_,x)=>[0,0,0,0,0,0,1,x,0,0,0,0,0,1]);
 const canvas={dataset:{renderer:'webgpu'},stallTrace:{reset(at){start=at;}},
  flightViewTrack:{load([row]){positions.push(row[7]);}}};
 const document={hidden:false,querySelector:()=>canvas,addEventListener(_,fn){hidden=fn;},
  removeEventListener(_,fn){assert.equal(fn,hidden);}};
 for(const [key,value] of Object.entries({document,requestAnimationFrame:fn=>{
  if(tick===30000)hidden();
  fn(tick);tick+=10000;
 }})){
  const saved=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key]);
 }
 const r=await timeReplay({poses,legs:4,diagnostic:true});
 assert.deepEqual(positions,[300,600,300,0,300,600,300,0]);
 assert.equal(start,0);
 assert.equal(r.hidden,true);
 assert.equal(r.end,80000);
 assert.deepEqual(r.gaps,Array(8).fill(10000));
});

test('paired controls keep order, matched quality and all missed frames',async()=>{
 const {compareLowPass}=await import('../scripts/lowpass-comparison.mjs');
 const runs=['A','B','B','A'].map((outDir,i)=>({...baseline(),outDir,
  url:'http://localhost/?bjorli10=native',route:'runway',seconds:80,browser:'Chrome',
  adapter:{isFallbackAdapter:false},host:{cpu:'test',power:{at:90000*i}},powerEnd:{at:90000*i+81000},
  frames:Array.from({length:81},(_,j)=>({ms:j*1000,x:j,y:10,z:0,trees:'high',clouds:'640x400',march:'160x100'})),errors:[],start:0,end:80000,timingOnly:true,hidden:false}));
 assert.equal(compareLowPass(runs).bothCandidateRunsPassed,true);
 const trial=structuredClone(runs);
 for(const r of trial.slice(1,3)){
  r.flight={trial:{gpuFlow:true,terrainFlow:true,terrainDetail:false}};
  r.url+='&gpuFlow=1&terrainFlow=1';
 }
 assert.equal(compareLowPass(trial).bothCandidateRunsPassed,true);
 const bands=structuredClone(trial);
 for(const r of bands.slice(1,3)){
  r.url+='&probeBands=1';
  r.flight.bands={left:2,right:2};
 }
 assert.equal(compareLowPass(bands).sessions[1].scheduling.probeBands,true);
 delete bands[1].flight.bands;
 assert.throws(()=>compareLowPass(bands));
 delete bands[2].flight.bands;
 assert.throws(()=>compareLowPass(bands));
 trial[1].flight.trial.gpuFlow=false;
 assert.throws(()=>compareLowPass(trial));
 trial[2].flight.trial.gpuFlow=false;
 assert.throws(()=>compareLowPass(trial));
 trial[2].flight.trial.gpuFlow=trial[1].flight.trial.gpuFlow=true;
 trial[1].url+='&terrainFlow=0';
 assert.throws(()=>compareLowPass(trial));
 for(const mutate of [r=>r.frames.length=1,r=>r.frames[20].x+=50,r=>r.powerEnd.at=0,
  r=>{r.gaps.push(...r.gaps);r.sizes.push(...r.sizes);r.end*=2;}]){
  const bad=structuredClone(runs);
  mutate(bad[1]);
  assert.throws(()=>compareLowPass(bad));
 }
 for(const r of runs.slice(1,3)){
  r.shadowPacking='single';
  r.url+='&shadowpack=1';
 }
 runs[1].gaps[0]+=50;
 for(let i=1;i<=4;i++)runs[1].gaps[i]-=10;
 assert.throws(()=>compareLowPass(runs),/Missing frame/);
 runs[1].end+=10;
 const r=compareLowPass(runs);
 assert.equal(r.controlSpread,0);
 assert.equal(r.bothCandidateRunsPassed,false);
 assert.ok(r.pairedFpsDeltas[0]<0);
 assert.throws(()=>compareLowPass(runs.toReversed()),/unordered/);
 runs[2].frames[0].clouds='320x200';
 assert.throws(()=>compareLowPass(runs),/Mismatched/);
});
