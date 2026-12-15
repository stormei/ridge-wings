import test from 'node:test';import assert from 'node:assert/strict';import {createLiftCue} from '../src/ui/radio-guide.js';
test('left-turn cue requires sustained actual lift and plays only once per flight',()=>{
 const cue=createLiftCue(),state={eligible:true,climb:1,thermal:2,bank:-.3,dt:.1};
 for(let i=0;i<60;i++)assert.equal(cue.update({...state,bank:.3}),false);
 for(let i=0;i<60;i++)assert.equal(cue.update({...state,thermal:0}),false);
 let plays=0;for(let i=0;i<200;i++)plays+=Number(cue.update(state));assert.equal(plays,1);
 cue.reset();plays=0;for(let i=0;i<50;i++)plays+=Number(cue.update(state));assert.equal(plays,1);
});
test('interrupted lift and inactive cockpit do not accumulate trigger time',()=>{
 const cue=createLiftCue(),state={eligible:true,climb:1,thermal:2,bank:-.3,dt:.1};
 for(let i=0;i<30;i++)assert.equal(cue.update(state),false);
 cue.update({...state,eligible:false});
 for(let i=0;i<30;i++)assert.equal(cue.update(state),false);
});
