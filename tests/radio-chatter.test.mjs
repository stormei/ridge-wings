import test from 'node:test';
import assert from 'node:assert/strict';
import {createRadioChatter} from '../src/audio/radio-chatter.js';
function setup(fetchAudio=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})){
 const played=[],nodes=[],statuses=[];
 const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}});
 const node=()=>{const n={gain:param(),frequency:param(),Q:param(),connect(other){return other},disconnect(){this.disconnected=true},start(){played.push(this)},stop(){this.stopped=true}};nodes.push(n);return n};
 const ctx={state:'running',currentTime:0,destination:{},createGain:node,createBiquadFilter:node,createBufferSource:node,decodeAudioData:async()=>({duration:63.17})};
 const radio=createRadioChatter({random:()=>0,fetchAudio,onStatus:s=>statuses.push(s)});
 const update=(time,extra={})=>radio.update({active:true,cockpit:true,time,...extra});return {radio,update,played,ctx,nodes,statuses};
}
test('recorded radio requires cockpit and gesture and stops immediately outside',async()=>{
 const {radio,update,played,ctx}=setup();await radio.attach(ctx);update(0);update(100);assert.equal(played.length,0);
 radio.unlock();update(101,{cockpit:false});update(110,{cockpit:false});assert.equal(played.length,0);update(111);update(119);assert.equal(played.length,1);
 update(120,{cockpit:false});assert.ok(played[0].stopped);radio.dispose();
});
test('whole recording finishes before a quiet interval; no overlapping sources',async()=>{
 const {radio,update,played,ctx}=setup();await radio.attach(ctx);radio.unlock();update(0);update(8);update(70);assert.equal(played.length,1);
 played[0].onended();update(90);assert.equal(played.length,1);update(107);assert.equal(played.length,2);radio.dispose();
});
test('hide, pause and volume zero each stop the recording',async()=>{
 for(const change of [{hidden:true},{active:false},{mute:true}]){const {radio,update,played,ctx}=setup();await radio.attach(ctx);radio.unlock();update(0);update(8);if(change.mute)radio.setVolume(0);else update(9,change);assert.ok(played[0].stopped);radio.dispose()}
});
test('missing asset stays silent with explicit status; dispose while loading is safe',async()=>{
 const a=setup(async()=>({ok:false}));await a.radio.attach(a.ctx);assert.equal(a.statuses.at(-1),'unavailable');a.radio.unlock();a.update(100);assert.equal(a.played.length,0);a.radio.dispose();
 const b=setup();const pending=b.radio.attach(b.ctx);b.radio.dispose();await pending;assert.ok(b.nodes.every(n=>n.disconnected));assert.ok(!b.statuses.includes('ready'));
});
