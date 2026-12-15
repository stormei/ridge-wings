import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {ACTION_MUSIC,ACTION_SHOTS,actionChapter} from '../src/showcase/showcase-action.js';
import {SHOWCASE_MUSIC_SRC} from '../src/audio/showcase-music.js';
import {SHOWCASE_LS8_FILES,ShowcaseFlightDynamics} from '../src/showcase/showcase-flight-dynamics.js';
import {ShowcaseWinchDynamics} from '../src/showcase/showcase-winch.js';
import {prepareSlopeFlyby} from '../src/showcase/showcase-slope-flyby.js';
test('action edit is separate, continuous and lands its end card before the audio tail',()=>{
 assert.match(SHOWCASE_MUSIC_SRC,/clear-skies/);assert.match(ACTION_MUSIC.src,/alex-morgan/);
 for(let i=0;i<ACTION_SHOTS.length;i++){const s=ACTION_SHOTS[i];assert.equal(actionChapter(s.start).index,s.index);assert.equal(actionChapter(s.start).local,0);if(i)assert.equal(ACTION_SHOTS[i-1].end,s.start);}
 assert.equal(actionChapter(7).index,8);assert.equal(actionChapter(113).index,3);
 assert.equal(actionChapter(130).index,3);assert.equal(ACTION_SHOTS.at(-1).end,ACTION_MUSIC.duration);
 assert.equal(actionChapter(130).fade,0,'ending CTA remains visible after the music ends');
 assert.equal(actionChapter(62).index,10);
 assert.equal(actionChapter(100).index,7,'preserve the final flying scene');
 assert.equal(actionChapter(27).index,11,'full electric cycle replaces the middle cloud and ridge shots');
 assert.equal(ACTION_SHOTS.filter(s=>s.index===7).length,1,'preserve the final cloud shot');
});
test('winch uses hook force, lifts off, releases and hands back a clean JSBSim state',async()=>{
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  for(const n of SHOWCASE_LS8_FILES)f.writeDataFile(`aircraft/ls8/${n}`,readFileSync(new URL(`../public/jsbsim-data/aircraft/ls8/${n}`,import.meta.url),'utf8'));
  f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});assert.ok(f.loadModel('ls8'));
  const winch=new ShowcaseWinchDynamics(f);winch.reset();const samples=[];
  for(let t=.1;t<=20;t+=.1){const s=winch.advance(t);assert.ok(Object.values(s).every(Number.isFinite));assert.ok(Math.abs(s.bank)<.03);samples.push(s);}
  assert.ok(samples.at(-1).y>80);assert.ok(samples.at(-1).speed>22);
  assert.ok(Math.max(...samples.map(s=>s.pitch))>.5);assert.ok(samples.at(-1).pitch<.16);
  assert.equal(winch.tension,0);assert.equal(f.getPropertyValue('external_reactions/winch_hitch/magnitude'),0);
  assert.deepEqual(winch.advance(20),winch.advance(20),'pause has no extra physics steps');
  winch.reset();const replay=winch.advance(20);assert.ok(replay.y>80&&replay.speed>22);
  const normal=new ShowcaseFlightDynamics(f);normal.reset({altitude:3500,cloudTurn:true});const s=normal.advance(10);assert.ok(s.speed>20&&s.speed<40);assert.equal(f.getPropertyValue('external_reactions/winch_hitch/magnitude'),0);
  const terrain=(x,z)=>1500+.3*(x+4600)+.15*(z+4200);
  const shot=prepareSlopeFlyby(normal,terrain,16),camera=shot.camera.clone();
  let closest=Infinity;
  for(let t=0;t<=16;t+=.1){const p=normal.advance(t);const x=shot.anchor.x+p.x,y=shot.anchor.y+p.y,z=shot.anchor.z+p.z;assert.ok(y-terrain(x,z)>55);closest=Math.min(closest,Math.hypot(x-camera.x,y-camera.y,z-camera.z));}
  assert.ok(closest<65&&closest>20,'a close pass without camera collision');assert.deepEqual(camera,shot.camera,'camera stays world-fixed');
 }finally{f.destroy();}
});
