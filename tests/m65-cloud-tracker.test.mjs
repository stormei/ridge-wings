import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudTracker} from '../scripts/m65-cloud-tracker.mjs';

const pose={x:0,z:0,altitude:1400,base:1750,fov:58,pitch:.45,heading:0,windFrom:0,windMps:0,time:0};
// A vertical cloud face at a known range. Generate the actual change
// of apparent size and bearing when the aircraft advances or turns.
function sky(p,top=610,east=0,north=710,extra=0){
 const width=800,height=500,out=new Uint8Array(width*height*3);
 const f=height/(2*Math.tan(p.fov*Math.PI/360));
 const cos=Math.cos(p.pitch),sin=Math.sin(p.pitch);
 for(let y=0;y<height;y++){
  const v=(250-y)/f;
  for(let x=0;x<width;x++){
   const u=(x-400)/f,w=cos-sin*v;
   const t=(north+p.z)/(w*Math.cos(p.heading)-u*Math.sin(p.heading));
   const side=p.x+t*(u*Math.cos(p.heading)+w*Math.sin(p.heading));
   const h=p.altitude-1400+t*(v*cos+sin)-extra;
   const cloud=Math.abs(side-east)<125&&h>300&&h<top;
   const r=h<395?110:230;
   const i=(width*y+x)*3;
   out[i]=cloud?r:75;out[i+1]=cloud?r:145;out[i+2]=cloud?r:220;
  }
 }
 return {out,width,height,channels:3};
}

test('growing and fading crowns lead to different decisions on identical final pixels',()=>{
 const read=top=>{
  const track=createCloudTracker();
  assert.equal(track(sky(pose,top),pose).choice,undefined);
  return track(sky(pose),{...pose,time:10});
 };
 const growing=read(440),fading=read(880);
 assert.deepEqual(growing.observation.single,fading.observation.single);
 assert.equal(growing.choice.state,'growing');
 assert.equal(fading.observation.patches[0].state,'dissipating');
 assert.equal(fading.choice,undefined);
});

test('approach, heading, drift and gaze change do not count as growth',()=>{
 const track=createCloudTracker();
 const first={...pose,x:-80,z:265,altitude:1415,heading:.08,pitch:.35,windFrom:Math.PI/2,windMps:4};
 track(sky(first,610,40),first);
 const p={...first,x:0,z:0,altitude:1400,heading:0,pitch:.45,time:10};
 const {choice}=track(sky(p),p);
 assert.equal(choice.state,'steady');
});

test('lost view, long gaps and time reversal require new evidence',()=>{
 const track=createCloudTracker(),pixels=sky(pose);
 for(const [time,heading] of [[0,0],[10,Math.PI],[20,0],[60,0],[55,0]]){
  const result=track(pixels,{...pose,time,heading});
  if(time===20)assert.equal(result.choice.state,'steady');
  else assert.equal(result.choice,undefined);
 }
 assert.equal(track(sky(pose,0),{...pose,time:65}).observation.patches.length,0);
});

test('a recently thinning patch needs sustained recovery, and a hold expires',()=>{
 for(const rebounding of [false,true]){
  const track=createCloudTracker();
  const see=(time,top)=>track(sky(pose,top),{...pose,time});
  see(0,880);
  assert.equal(see(10,610).observation.patches[0].state,'dissipating');
  const held=see(20,610);
  assert.equal(held.observation.patches[0].hold,true);
  assert.equal(held.choice,undefined);
  const next=see(30,rebounding?850:610);
  if(rebounding)assert.equal(next.choice.state,'growing');
  else{
   assert.equal(next.choice,undefined);
   assert.equal(see(40,610).choice,undefined);
   assert.equal(see(50,610).choice.state,'steady');
  }
 }
});

test('motion estimates range to an elevated shelf from the cockpit images',()=>{
 const first={...pose,z:350},now={...pose,time:10};
 function see(parallax){
  const track=createCloudTracker({parallax});
  track(sky(first,610,0,1000,150),first);
  return track(sky(now,610,0,1000,150),now);
 }
 const fixed=see(false).observation.single,moving=see(true).choice;
 assert.ok(Math.abs(moving.south+1000)<100);
 assert.ok(Math.abs(moving.south+1000)<Math.abs(fixed.south+1000));
 assert.equal(moving.state,'steady');
});

test('a wind correction for the inflow lip leaves the photographed location intact',()=>{
 const p={...pose,windMps:2,windFrom:0,closeEntry:true};
 const first={...p,z:300};
 const track=createCloudTracker({parallax:true});
 track(sky(first),first);
 const {choice,observation:{single}}=track(sky(p),{...p,time:10});
 assert.ok(choice.lean>0&&choice.lean<single.lean);
 const projected=(single.south+single.lean*Math.cos(single.direction))*(1+choice.height/350);
 assert.ok(Math.abs(choice.south+choice.lean*Math.cos(choice.direction)-projected)<1e-6);
});
