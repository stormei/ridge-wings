import test from 'node:test';
import assert from 'node:assert/strict';
import {createBufferedMusicLoop} from '../src/audio/buffered-music-loop.js';

test('one source runs across wraps and resumes at its wrapped offset',async()=>{
 const starts=[];
 let context;
 class Context{
  constructor(){context=this;this.state='running';this.currentTime=0;}
  createGain(){return {gain:{},connect(){},disconnect(){}};}
  createBufferSource(){return {start(time,offset){starts.push({time,offset,loop:this.loop});},connect(){},disconnect(){},stop(){}};}
  async decodeAudioData(){return {duration:80};}
  async close(){this.state='closed';}
 }
 const player=createBufferedMusicLoop('data:audio/mpeg;base64,AA==',Context);
 await player.play();
 context.currentTime=162.5;assert.equal(player.currentTime,2.5);
 player.pause();context.currentTime=167;await player.play();
 assert.deepEqual(starts,[{time:0,offset:0,loop:true},{time:167,offset:2.5,loop:true}]);
 player.dispose();assert.equal(context.state,'closed');
});
