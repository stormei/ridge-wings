import test from 'node:test';
import assert from 'node:assert/strict';
import {TRAILER_SHOTS,trailerChapter} from '../src/showcase/showcase-trailer.js';
import {SHOWCASE_MUSIC_DURATION} from '../src/audio/showcase-music.js';
test('trailer covers original music continuously and ends on sunset',()=>{
 assert.equal(TRAILER_SHOTS[0].start,0);
 TRAILER_SHOTS.slice(1).forEach((s,i)=>assert.equal(s.start,TRAILER_SHOTS[i].end));
 assert.equal(TRAILER_SHOTS.at(-1).end,SHOWCASE_MUSIC_DURATION);
 assert.equal(trailerChapter(SHOWCASE_MUSIC_DURATION).index,3);
});
test('physics shots retain action routing without changing original soundtrack',()=>{
 for(const s of TRAILER_SHOTS){
  const c=trailerChapter((s.start+s.end)/2);
  assert.equal(c.index,s.index);assert.equal(c.action,true);
  assert.ok(c.fade>=0&&c.fade<=1);
 }
 assert.deepEqual(TRAILER_SHOTS.map(s=>s.index),[0,4,9,10,11,2,3]);
});
test('cuts scale to actual media duration and clamp seeks',()=>{
 assert.equal(trailerChapter(-1).local,0);
 assert.equal(trailerChapter(80,SHOWCASE_MUSIC_DURATION*2).index,4);
 assert.equal(trailerChapter(999).index,3);
});
