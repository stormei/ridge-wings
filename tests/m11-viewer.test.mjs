import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
const radToDeg=x=>x*180/Math.PI;
import {presets,reviewPose,reviewState,viewURL} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {createViewTrack} from '../src/rendering/flight-view-track.js';

const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const terrain={frame,elevationMsl:()=>610};
const read=text=>reviewState(new URLSearchParams(text));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

test('review link restores each bounded preset, time and station while preserving A/B flags',()=>{
 for(const preset of Object.keys(presets)){
  const url=new URL('https://example.test/?sceneryreview='+preset+'&clean=1&forestRealism=0');
  const state={...reviewState(url.searchParams),time:11.75,agl:145,pitch:-18,view:'cockpit',trees:false};
  const link=viewURL(url,state);
  assert.deepEqual(reviewState(link.searchParams),state);
  assert.equal(link.searchParams.get('clean'),'1');
  assert.equal(link.searchParams.get('forestRealism'),'0');
 }
 const state=read('sceneryreview=__proto__&heading=Infinity&agl=-10&pitch=42&time=6.21');
 assert.equal(state.preset,'valley');
 assert.equal(state.heading,presets.valley.heading);
 assert.equal(state.agl,2);
 assert.equal(state.pitch,25);
 assert.equal(state.time,6.25);
});

test('review track keeps a common eye in metres at both stations and uses the AS 33 forward axis',()=>{
 const canvas={},track=createViewTrack(canvas,'replay',true);
 for(const name of Object.keys(presets))for(const view of ['landscape','cockpit']){
  const state=read('sceneryreview='+name+'&view='+view);
  const row=reviewPose(state,terrain);
  canvas.flightViewTrack.load([row]);
  assert.equal(canvas.flightViewTrack.playing,false);
  const eye=Vector3.FromArray(row,7);
  const direction=new Vector3(0,0,-1).applyRotationQuaternion(Quaternion.FromArray(row,10));
  const plane=new Vector3(0,0,1).applyRotationQuaternion(Quaternion.FromArray(row,3));
  close(frame.toMsl(eye.y),610+state.agl);
  close(eye.x,state.x);close(eye.z,state.z);
  close(radToDeg(Math.asin(direction.y)),state.pitch);
  for(const v of [direction,plane])close((radToDeg(Math.atan2(v.x,-v.z))+360)%360,state.heading);
  if(view==='landscape')close(Vector3.Dot(eye.subtract(Vector3.FromArray(row)),direction),5);
 }
 track.dispose();
 assert.equal(canvas.flightViewTrack,undefined);
});

test('missing terrain never turns into a fabricated sea-level camera',()=>{
 assert.equal(reviewPose(read(''),{frame,elevationMsl:()=>null}),null);
});
