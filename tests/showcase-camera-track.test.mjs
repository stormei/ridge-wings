import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ShowcaseCameraTrack} from '../src/showcase/showcase-camera-track.js';

test('camera follows steady flight without accumulating tracking lag',()=>{
 const track=new ShowcaseCameraTrack(),velocity=new Vector3(25,0,0);
 for(let i=0;i<600;i++){
  const time=i/60,position=new Vector3(time*25,0,0);
  assert.ok(Vector3.Distance(track.update(position,velocity,time),position)<1e-8);
 }
});

test('camera absorbs rapid heave instead of matching aircraft wobble',()=>{
 const track=new ShowcaseCameraTrack();let peak=0;
 for(let i=0;i<600;i++){
  const time=i/60,w=2*Math.PI*2;
  const center=track.update(new Vector3(time*25,Math.cos(w*time),0),new Vector3(25,-w*Math.sin(w*time),0),time);
  if(time>3)peak=Math.max(peak,Math.abs(center.y));
 }
 assert.ok(peak<.3,`camera heave ${peak}`);
});

test('pause preserves pose and a timeline seek resets tracking',()=>{
 const track=new ShowcaseCameraTrack(),velocity=new Vector3(25,0,0);
 const first=track.update(new Vector3(10,20,30),velocity,1).clone();
 assert.deepEqual(track.update(new Vector3(99,99,99),velocity,1),first);
 const reset=new Vector3(0,0,0);
 assert.deepEqual(track.update(reset,velocity,0),reset);
});
