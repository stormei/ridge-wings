import test from 'node:test';
import assert from 'node:assert/strict';
import {InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {eaglePose,createLandingEagles} from '../src/ui/landing/landing-eagles.js';
test('eagles move continuously, glide mostly and have bounded wingbeats',()=>{
 for(let i=0;i<3;i++)for(let t=0;t<100;t+=.02){
  const a=eaglePose(t,i),b=eaglePose(t+.016,i);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.04);
  assert.ok(Math.abs(a.wing)<.4);assert.ok(Math.abs(a.wing-b.wing)<.07);
 }
});
test('three landing birds remain above terrain and are removed on teardown',()=>{
 const scene=new InspectionFrame(),birds=createLandingEagles(scene,{origin:{x:0,y:500,z:0},heading:0,heightAt:()=>490});
 birds.update(10);assert.equal(scene.airfieldParts[0].children.length,3);
 for(const bird of scene.airfieldParts[0].children)assert.ok(bird.position.y>=550);
 birds.dispose();assert.equal(scene.airfieldParts.length,0);
});
