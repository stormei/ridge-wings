import test from 'node:test';
import assert from 'node:assert/strict';
import {showcaseChapter,piperScenicPosition,piperCameraOffset,showcaseOpeningTitle,showcaseClosingTitle,finaleCameraOffset,showcaseCloudStreetPose} from '../src/showcase/showcase-director.js';
test('closing title waits for dark scenery and fades away during the silent hold',()=>{
 assert.equal(showcaseClosingTitle(180,195).opacity,0);
 assert.equal(showcaseClosingTitle(180,195).darkness,0);
 assert.equal(showcaseClosingTitle(184,195).darkness,1);
 assert.equal(showcaseClosingTitle(184,195).opacity,0);
 assert.ok(showcaseClosingTitle(185,195).opacity>0);
 assert.equal(showcaseClosingTitle(187,195).opacity,1);
 assert.equal(showcaseClosingTitle(195,195,8).opacity,0);
});
test('studio, designer, title and subtitle appear in cinematic sequence',()=>{
 for(const time of [0,3,7,9.99,10])assert.equal(showcaseOpeningTitle(time).opacity,0);
 for(const [time,stage,opacity] of [[13,'studio',1],[17,'studio',1],[20,'studio',0],[21,'designer',0],[23,'designer',1],[29,'designer',0],[30,'title',0],[33,'title',1]]){
  const cue=showcaseOpeningTitle(time);assert.equal(cue.stage,stage);assert.equal(cue.opacity,opacity);
 }
 assert.equal(showcaseOpeningTitle(33).subtitleOpacity,0);
 assert.equal(showcaseOpeningTitle(34).subtitleOpacity,0);
 assert.equal(showcaseOpeningTitle(37).subtitleOpacity,1);
 assert.equal(showcaseOpeningTitle(45).opacity,0);
});
test('six cinematic chapters include the AS33 electric sequence without extending the soundtrack',()=>{
 for(const [time,index] of [[0,0],[44.99,0],[45,4],[76.99,4],[77,1],[97.99,1],[98,11],[135.99,11],[136,2],[188.99,2],[189,3],[225,3]])assert.equal(showcaseChapter(time).index,index);
 for(const time of [0,45,77,98,136,189])assert.equal(showcaseChapter(time).fade,1);
 for(const time of [10,60,145])assert.equal(showcaseChapter(time).fade,0);
});
test('external cloud surfing follows a smooth coordinated turn with stable chase framing',()=>{
 const route={x:0,z:0,heading:1.92,altitude:1700,speed:27};
 const a=showcaseCloudStreetPose(route,0,28),b=showcaseCloudStreetPose(route,28,28);
 assert.ok(b.heading<a.heading-1,'turn beside the cloud wall');
 assert.ok(Math.abs(a.bank)>.2&&Math.abs(a.bank)<.4);
 for(let t=0;t<28;t+=.1){
  const p=showcaseCloudStreetPose(route,t,28),q=showcaseCloudStreetPose(route,t+.1,28);
  assert.ok(q.position.distanceTo(p.position)>3.7&&q.position.distanceTo(p.position)<3.9);
  assert.ok(Math.abs(q.heading-p.heading)<.007);
  assert.ok(p.position.y>=route.altitude+1300&&p.position.y<route.altitude+1320,'fly within the deep cumulus layer, not below it');
  assert.ok(p.camera.distanceTo(p.position)>22&&p.camera.distanceTo(p.position)<24);
  assert.ok(q.camera.distanceTo(p.camera)<4.1);
  assert.ok(p.camera.y>p.position.y);
 }
});
test('finale starts safely beside the wing and smoothly pulls back',()=>{
 const start=finaleCameraOffset(0),end=finaleCameraOffset(1);
 assert.ok(start.x>7.5);assert.ok(end.length()>start.length());
 assert.ok(end.length()<42,'keep the featured aircraft prominent');
 assert.deepEqual(finaleCameraOffset(.1),start);
 for(let u=0;u<1;u+=.01)assert.ok(finaleCameraOffset(u+.01).distanceTo(finaleCameraOffset(u))<2);
});
test('chapters stretch to the soundtrack and hold the final shot at its end',()=>{
 const end=showcaseChapter(300,300);
 assert.equal(end.index,3);assert.ok(end.fade>.99);
 assert.equal(showcaseChapter(45,300).index,4);
 assert.equal(showcaseChapter(400,300).index,3);
});
test('Piper route is smooth, bounded and travels at scenic flight speed',()=>{
 for(let t=0;t<90;t++){
  const a=piperScenicPosition(t),b=piperScenicPosition(t+1);
  assert.ok(a.distanceTo(b)>32&&a.distanceTo(b)<36);assert.equal(a.y,1450);
  assert.ok(b.x<a.x&&b.z<a.z,'pass travels northwest along the valley');
 }
});
test('Piper camera makes one smooth elevated orbit per scene',()=>{
 assert.ok(piperCameraOffset(0).distanceTo(piperCameraOffset(100))<1e-10);
 for(let t=0;t<100;t++){
  const p=piperCameraOffset(t);
  assert.equal(p.y,18);assert.ok(Math.abs(Math.hypot(p.x,p.z)-40)<1e-10);
  assert.ok(p.distanceTo(piperCameraOffset(t+.01))<.03);
 }
});
