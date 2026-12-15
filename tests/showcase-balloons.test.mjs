import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {balloonAnchor,balloonPose,burnerPulse,burnerEffect,showcaseCameraTime,BALLOON_PALETTES,landingBalloonRespawn} from '../src/showcase/showcase-balloons.js';
test('landing stream respawns well ahead and below the camera with varied positions',()=>{
 const camera={x:100,y:2400,z:-200},heading=2.3;
 for(let i=0;i<21;i++)for(let cycle=1;cycle<=10;cycle++){
  const p=landingBalloonRespawn(i,cycle,camera,heading);
  const depth=(p.x-camera.x)*Math.sin(heading)-(p.z-camera.z)*Math.cos(heading);
  assert.ok(depth>=1899&&depth<=2801);
  assert.ok(p.y<=camera.y-150&&p.y>=camera.y-320);
  assert.notDeepEqual(p,landingBalloonRespawn(i,cycle+1,camera,heading));
 }
});
test('burner flicker stays bounded, staggered, deterministic and fully off between bursts',()=>{
 for(let i=0;i<21;i++)for(let t=0;t<100;t+=.07){
  const e=burnerEffect(t,i);assert.ok(e.flame>=0&&e.flame<=1.000001);assert.ok(e.glow>=0&&e.glow<=1);
  assert.ok(e.stretch>=.88&&e.stretch<=1.12);
  assert.deepEqual(e,burnerEffect(t,i));
 }
 assert.equal(burnerEffect(10,0).glow,0);assert.equal(burnerEffect(10,0).flame,0);
 assert.ok(burnerEffect(2,0).glow>.8);assert.equal(burnerEffect(2,1).glow,0);
});
test('slow flyby uses rich fabric colours without clipped white or primary dyes',()=>{
 assert.equal(showcaseCameraTime(100),40);
 for(const palette of BALLOON_PALETTES)for(const hex of palette){
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16));
  assert.ok(Math.max(...rgb)-Math.min(...rgb)>35);
  assert.ok(Math.max(...rgb)<240);
  assert.ok(Math.min(...rgb)>25);
 }
 const anchor=balloonAnchor(0,0);
 for(let time=0;time<200;time+=1){
  const a=balloonPose(anchor,time,0,0),b=balloonPose(anchor,time+.033,0,0);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/.033<.2);
 }
});
test('balloons drift smoothly in world space and stay above the terrain',()=>{
 for(let i=0;i<21;i++){
  const a=balloonAnchor(i,-1.2);
  for(let t=0;t<900;t+=3){
   const p=balloonPose(a,t,i,2200),next=balloonPose(a,t+.033,i,2200);
   assert.ok(p.y>=2300);assert.ok(Math.hypot(p.x-next.x,p.y-next.y,p.z-next.z)<.04);
   assert.ok(Math.abs(p.x-a.x)<=140);assert.ok(Math.abs(p.roll)<=.012);
  }
 }
});
test('burner duty cycle is bounded and has long off periods',()=>{
 let on=0;for(let t=0;t<37;t+=.1){const v=burnerPulse(t,0);assert.ok(v>=0&&v<=1);if(v>0)on++;}
 assert.ok(on<45);assert.equal(burnerPulse(10,0),0);
});
test('bundled CC0 models are genuine bounded GLBs with material and geometry data',()=>{
 for(const name of ['envelope','envelope-refined','basket']){
  const b=fs.readFileSync(new URL(`../public/models/balloons/${name}.glb`,import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);assert.ok(b.length<(name==='envelope-refined'?4000000:300000));
  const j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.ok(j.meshes.length>0&&j.materials.length>0);
 }
});
