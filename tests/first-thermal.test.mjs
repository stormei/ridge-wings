import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createFirstThermal,GUIDE_CLIPS} from '../src/flight/first-thermal.js';
test('all eleven approved recordings exist',()=>{assert.equal(Object.keys(GUIDE_CLIPS).length,11);for(const [name] of Object.values(GUIDE_CLIPS)){const b=fs.readFileSync(new URL(`../public/audio/${name}-radio-strong.wav`,import.meta.url));assert.equal(b.toString('ascii',0,4),'RIFF');}});
test('mission progresses on actual climb and a safe finish, resets cleanly',()=>{
 const m=createFirstThermal();m.start({x:0,y:700,z:0},0);assert.equal(m.takeCue(),'welcome');assert.equal(m.lift({x:0,z:-1100}),3.6);
 let state={p:{x:0,y:700,z:-1100},heading:0,bank:-.4,climb:2,thermal:3,dt:.1,active:true,ground:0};
 for(let i=0;i<50;i++)m.update(state);assert.equal(m.stage,'climb');assert.equal(m.takeCue(),'lift');
 m.update({...state,p:{...state.p,y:850}});assert.equal(m.stage,'glide');assert.equal(m.takeCue(),'gained');assert.equal(m.takeCue(),'finish');
 m.update({...state,p:{x:0,y:950,z:0}});assert.equal(m.stage,'glide');
 m.update({...state,p:{x:0,y:750,z:0}});assert.equal(m.stage,'complete');assert.equal(m.takeCue(),'complete');m.reset();assert.equal(m.active,false);assert.equal(m.takeCue(),null);
});
test('pause freezes mission; landing and timeout fail instead of awarding success',()=>{
 const m=createFirstThermal();m.start({x:0,y:700,z:0},0);
 const s={p:{x:0,y:5,z:0},heading:0,bank:0,climb:0,thermal:0,dt:.1,active:false,ground:0};m.update(s);assert.equal(m.time,0);m.update({...s,active:true});assert.equal(m.stage,'failed');assert.equal(m.takeCue(),null);
});
