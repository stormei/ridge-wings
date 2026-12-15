import test from 'node:test';
import assert from 'node:assert/strict';
import {compareGhostCoreDistance,ghostPathSeconds,thermallingReplayCues} from '../src/flight/thermalling-replay-cues.js';

function circle({offset=0,direction=1,drift=1}={}){
 return Array.from({length:81},(_,i)=>{
  const t=i*.5,angle=direction*t*Math.PI/20,coreX=2*t*drift,coreZ=3*t*drift;
  return {t,coreX,coreZ,x:coreX+offset+135*Math.sin(angle),z:coreZ-135*Math.cos(angle),bank:direction*32};
 });
}

test('a centred circle yields no correction, even in a drifting thermal',()=>{
 assert.deepEqual(thermallingReplayCues(circle()),[]);
});

test('offset turns suggest easing inbound and tightening outbound in either direction',()=>{
 for(const direction of [-1,1]){
  const samples=circle({offset:220,direction}),cues=thermallingReplayCues(samples);
  assert.deepEqual(cues.map(cue=>cue.action).sort(),['ease','tighten']);
  for(const cue of cues){
   const i=samples.findIndex(sample=>sample.t===cue.t);
   const distance=s=>Math.hypot(s.x-s.coreX,s.z-s.coreZ);
   const radial=distance(samples[i+1])-distance(samples[i-1]);
   assert.equal(cue.action,radial<0?'ease':'tighten');
  }
  const still=thermallingReplayCues(circle({offset:220,direction,drift:0}));
  assert.deepEqual(cues.map(cue=>cue.t),still.map(cue=>cue.t));
 }
});

test('replay suppresses corrections during straight flight or with missing core data',()=>{
 const samples=circle({offset:220});
 assert.deepEqual(thermallingReplayCues(samples.map(sample=>({...sample,bank:0}))),[]);
 assert.deepEqual(thermallingReplayCues(samples.map(sample=>({...sample,coreX:undefined}))),[]);
});

test('ghost starts at the cue and follows the adjusted bank used to score it',()=>{
 for(const direction of [-1,1]){
  const samples=circle({offset:220,direction});
  for(const cue of thermallingReplayCues(samples)){
   const i=samples.findIndex(sample=>sample.t===cue.t),a=samples[i-2],b=samples[i+2];
   const speed=Math.hypot((b.x-b.coreX)-(a.x-a.coreX),(b.z-b.coreZ)-(a.z-a.coreZ))/(b.t-a.t);
   const adjustedBank=(32+(cue.action==='ease'?-8:8))*Math.PI/180;
   const radius=speed**2/(9.81*Math.tan(adjustedBank));
   const end=cue.ghost.at(-1),expectedChord=2*radius*Math.sin(speed*ghostPathSeconds/(2*radius));
   assert.deepEqual(cue.ghost[0],{east:cue.east,north:cue.north});
   assert.ok(Math.abs(Math.hypot(end.east-cue.east,end.north-cue.north)-expectedChord)<1e-8);
   const early=cue.ghost[1],middle=cue.ghost[4];
   const cross=(early.east-cue.east)*(middle.north-early.north)-(early.north-cue.north)*(middle.east-early.east);
   assert.equal(Math.sign(cross),-direction);
  }
 }
});

test('ghost distance is compared with the interpolated recorded core offset exactly six seconds later',()=>{
 const samples=[{t:5,x:120,z:0,coreX:100,coreZ:0},{t:9,x:280,z:40,coreX:220,coreZ:40}];
 const cue={t:1,ghost:[{east:15,north:20}]};
 assert.deepEqual(compareGhostCoreDistance(cue,samples),{actual:{east:40,north:0},actualDistance:40,ghostDistance:25,closerBy:15});
 assert.equal(compareGhostCoreDistance({...cue,ghost:[{east:45,north:0}]},samples).closerBy,-5);
 assert.equal(compareGhostCoreDistance({...cue,ghost:[{east:40,north:0}]},samples).closerBy,0);
 assert.equal(compareGhostCoreDistance({...cue,t:4},samples),null);
 assert.equal(compareGhostCoreDistance(cue,[samples[0],{...samples[1],coreX:undefined}]),null);
});
