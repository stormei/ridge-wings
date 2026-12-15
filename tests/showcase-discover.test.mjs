import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {DISCOVER_SHOTS,discoverChapter,discoverCaptionOpacity,frameDiscover} from '../src/showcase/showcase-discover.js';
import {SHOWCASE_MUSIC_DURATION} from '../src/audio/showcase-music.js';
test('product reel covers full original soundtrack with nine continuous shots',()=>{
 assert.equal(DISCOVER_SHOTS.length,9);assert.equal(DISCOVER_SHOTS[0].start,0);
 DISCOVER_SHOTS.slice(1).forEach((s,i)=>assert.equal(s.start,DISCOVER_SHOTS[i].end));
 assert.equal(DISCOVER_SHOTS.at(-1).end,SHOWCASE_MUSIC_DURATION);
 for(const s of DISCOVER_SHOTS){const c=discoverChapter(s.start+.1);assert.equal(c.index,s.index);assert.ok(c.action);assert.ok(c.fade>=0&&c.fade<=1);}
 assert.equal(discoverChapter(999).index,3);assert.equal(discoverChapter(-1).local,0);
});
test('captions leave most of each shot clear',()=>{assert.equal(discoverCaptionOpacity(0,24),0);assert.equal(discoverCaptionOpacity(4,24),1);assert.equal(discoverCaptionOpacity(12,24),0);});
test('camera composition never changes physical aircraft pose',()=>{
 const hero=new THREE.Object3D();hero.position.set(100,1000,-200);hero.userData.showcaseHeading=.5;
 for(const shot of DISCOVER_SHOTS.filter(s=>s.camera)){
  const camera=new THREE.PerspectiveCamera();frameDiscover({...shot,local:5,duration:20},camera,hero);
  assert.deepEqual(hero.position.toArray(),[100,1000,-200]);assert.ok(camera.position.y>hero.position.y);assert.ok(camera.position.distanceTo(hero.position)<160);
 }
});
