import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Group,Vector3} from 'three';
import {bjorliPhotoHour,bjorliPhotoInstant,createLandingCameras,landingShotAt} from '../src/ui/landing/landing-camera.js';

const starts=new Map();
let length=0;
while(landingShotAt(length+.001).lap===0){
 const shot=landingShotAt(length+.001);
 starts.set(shot.name,length);
 length+=shot.seconds;
}
test('the first minute reaches cloud base and linked aircraft shots cut on action',()=>{
 assert.ok(starts.get('arcus-cloud-cockpit')<60);
 for(const [a,b] of [['arcus-model','arcus-cloud-cockpit'],['arcus-quarter','arcus-chase'],['valley-return','village-overview']]){
  const cut=starts.get(b)||length;
  assert.equal(landingShotAt(cut-.001).name,a);
  assert.equal(landingShotAt(cut+.001).name,b);
  assert.equal(landingShotAt(cut-.001).fade,0);
  assert.equal(landingShotAt(cut+.001).fade,0);
 }
 assert.ok(!starts.has('romsdalshorn-cockpit'));
});
test('the closing aircraft lands in the upper right and the valley camera is continuous across the loop',()=>{
 const plane=new Group();plane.position.set(450,1800,700);
 for(const aspect of [16/9,.65]){
  const camera=new PerspectiveCamera(50,aspect,1,500000);
  const frame=createLandingCameras({bearing:.7,heightAt:()=>500});
  frame(length-.001,camera,[plane]);camera.updateMatrixWorld();
  const screen=plane.position.clone().project(camera);
  assert.ok(screen.x>0&&screen.x<1&&screen.y>0&&screen.y<1);
  const from=camera.position.clone(),view=camera.getWorldDirection(new Vector3());
  frame(length+.001,camera,[plane]);
  assert.ok(from.distanceTo(camera.position)<.01);
  assert.ok(view.distanceTo(camera.getWorldDirection(new Vector3()))<.00001);
 }
});

test('cloud-base dynamics pairs bank and gust cues with the demonstration',()=>{
 const start=starts.get('arcus-cloud-cockpit');
 const at=t=>landingShotAt(start+t);
 assert.equal(at(1).title,'Flight dynamics');
 assert.equal(at(10.9).cloudProfile,at(1).cloudProfile);
 assert.equal(landingShotAt(starts.get('arcus-model')+1).cloudProfile.id,'arcus-clear');
 assert.equal(at(7).gustStrength,0);
 assert.equal(at(7).panelLook,1);
 const shower=landingShotAt(starts.get('weather-panorama')+15);
 assert.equal(at(11).fade,0);
 for(const t of [0,1,11,19,28]){
  assert.equal(at(t).cloudProfile,shower.weather);
  assert.equal(at(t).cloudBaseClearance,shower.cloudBaseClearance);
 }
 assert.equal(at(12).panelLook,0);
 assert.ok(at(13).gustStrength>.9);
 assert.ok(at(8).bankTargetRad>at(3).bankTargetRad+.3);
 assert.ok(at(13).verticalGustMps>2&&at(16).verticalGustMps<-2);
 assert.ok(at(27).stickView>.99);
 assert.equal(landingShotAt(starts.get('arcus-chase')+.1).seconds,12);
});

test('cloud cockpit leads directly into the two wing detail shots',()=>{
 const ids=[...starts.keys()],i=ids.indexOf('arcus-cloud-cockpit');
 const sequence=ids.slice(i+1,i+3);
 assert.deepEqual(sequence,['arcus-quarter','arcus-chase']);
 for(const id of sequence){
  const shot=landingShotAt(starts.get(id)+8);
  assert.equal(shot.cloudBaseClearance,-170);
  assert.equal(shot.cloudProfile.id,'sunlit-cumulus');
  assert.equal(shot.hour,bjorliPhotoHour);
 }
 const weatherAt=t=>landingShotAt(starts.get('weather-panorama')+t);
 const rain=weatherAt(19);
 assert.equal(rain.seconds,27);
 assert.equal(weatherAt(17).canopyRain,0);
 assert.equal(weatherAt(17).rainIntensity,0);
 assert.ok(weatherAt(17.5).rainIntensity>0);
 assert.equal(weatherAt(26.9).canopyRain,1.7);
 assert.equal(weatherAt(26.9).rainIntensity,1);
 assert.ok(rain.canopyRain>.95&&rain.weather.cover<.68&&rain.weather.mid===0);
 assert.ok(rain.weather.depth>1500&&rain.cloudBaseClearance>0);
});

test('Bjorli cuts retain the imagery lighting through each shot and the loop',()=>{
 const date=new Date(bjorliPhotoInstant);
 assert.equal(date.toISOString().slice(0,10),'2018-06-09');
 assert.equal(date.getUTCHours()+2+date.getUTCMinutes()/60,bjorliPhotoHour);
 for(const [name,start] of starts){
  const shot=landingShotAt(start+.01);
  if(name==='ridge'){
   assert.equal(shot.seconds,17);
   assert.equal(shot.hour,21.4);
   assert.equal(landingShotAt(start+16.99).hour,21.4+84/3600);
   continue;
  }
  const expected=name==='molde-fjord'?17.1:bjorliPhotoHour;
  assert.equal(shot.hour,expected);
  assert.equal(landingShotAt(start+shot.seconds-.01).hour,expected);
 }
});
