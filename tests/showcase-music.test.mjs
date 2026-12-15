import test from 'node:test';
import assert from 'node:assert/strict';
import {createShowcaseMusic,LANDING_LOOP_MUSIC} from '../src/audio/showcase-music.js';
test('landing track loops and is released when leaving the homepage',async()=>{
 let audio;
 class FakeAudio{constructor(src){audio=this;this.src=src;}async play(){this.paused=false;}pause(){this.paused=true;}removeAttribute(){this.src='';}load(){}}
 const button={setAttribute(){}};
 const music=createShowcaseMusic(button,FakeAudio,{...LANDING_LOOP_MUSIC,loop:true});
 await Promise.resolve();
 assert.equal(audio.loop,true);assert.equal(audio.src,'/audio/orchestronika-the-flight-loop.mp3?v=2');assert.equal(button.title,'The Flight — Orchestronika');
 music.update(1,false);assert.ok(audio.volume>0);
 music.dispose();assert.equal(audio.paused,true);assert.equal(audio.src,'');assert.equal(button.onclick,null);
});
test('showcase music fades, pauses, mutes and releases its source',async()=>{
 let audio;
 class FakeAudio{constructor(src){audio=this;this.src=src;this.paused=true;}async play(){this.paused=false;}pause(){this.paused=true;}removeAttribute(){this.src='';}load(){this.released=true;}}
 const button={setAttribute(){}};
 const music=createShowcaseMusic(button,FakeAudio);await Promise.resolve();
 assert.equal(audio.src,'/audio/clear-skies-scott-buckley.mp3');
 assert.match(button.title,/Scott Buckley/);
 music.update(1,false);assert.equal(audio.volume,.095);
 music.update(10,false);assert.equal(audio.volume,.38);
 music.update(0,true);assert.ok(audio.paused);assert.equal(audio.volume,0);
 music.update(0,false);await Promise.resolve();assert.equal(audio.paused,false);
 button.onclick();assert.ok(audio.muted&&!audio.paused);
 button.onclick();await Promise.resolve();assert.equal(audio.muted,false);
 music.update(0,true);
 music.setTrack('/audio/man-from-hyde-park-amarent.mp3','Credits · Amarent');
 assert.equal(audio.src,'/audio/man-from-hyde-park-amarent.mp3');
 assert.equal(button.title,'Credits · Amarent');assert.ok(audio.paused);assert.equal(audio.volume,0);
 music.seek(0);music.update(0,false);await Promise.resolve();assert.equal(audio.paused,false);
 music.dispose();assert.ok(audio.paused&&audio.released);assert.equal(audio.src,'');
});
test('autoplay denial offers an explicit retry',async()=>{
 let audio;
 class FakeAudio{constructor(){audio=this;}async play(){if(!this.allowed)throw Error('NotAllowedError');this.paused=false;}pause(){}removeAttribute(){}load(){}}
 const button={setAttribute(){}};const music=createShowcaseMusic(button,FakeAudio);
 await Promise.resolve();await Promise.resolve();assert.equal(button.textContent,'Play music');
 audio.allowed=true;button.onclick();await Promise.resolve();assert.equal(button.textContent,'Mute music');music.dispose();
});
