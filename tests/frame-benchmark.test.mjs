import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameBenchmark} from '../src/rendering/frame-benchmark.js';
const context={signature:'1280x720/field/trees',ready:true,hidden:false};
const frame=now=>({now,gap:20,cpu:3,render:2});
test('benchmark excludes warm-up and measures a timed frame window',()=>{
 const b=createFrameBenchmark({warmupMs:100,durationMs:100});b.start(0,context);
 b.sample(frame(80),context);assert.equal(b.state.phase,'warming');
 b.sample(frame(100),context);assert.equal(b.state.phase,'measuring');
 for(let t=120;t<=200;t+=20)b.sample(frame(t),context);
 assert.equal(b.state.result.frames,5);assert.equal(b.state.result.elapsedMs,100);assert.equal(b.state.result.fps,50);assert.equal(b.state.result.p95,20);
});
test('new scenery work restarts warm-up instead of contaminating measurement',()=>{
 const b=createFrameBenchmark({warmupMs:100,durationMs:100});b.start(0,context);b.sample(frame(100),context);b.sample(frame(120),context);
 b.sample(frame(140),{...context,ready:false});assert.equal(b.state.phase,'warming');assert.equal(b.state.frames.length,0);
 b.sample(frame(200),context);assert.equal(b.state.phase,'warming');b.sample(frame(240),context);assert.equal(b.state.phase,'measuring');
});
for(const change of [{signature:'changed resolution'},{signature:'changed view'},{hidden:true},{focused:false}])test(`benchmark rejects ${JSON.stringify(change)}`,()=>{
 const b=createFrameBenchmark();b.start(0,context);b.sample(frame(10),{...context,...change});assert.equal(b.state.phase,'invalid');assert.ok(b.state.reason);
});
test('preparation permits adaptive cloud changes, then locks sample quality',()=>{
 const b=createFrameBenchmark({warmupMs:100,durationMs:100}),c={...context,baseSignature:'same view'};
 b.start(0,c,{prepareMs:100});b.sample(frame(50),{...c,signature:'lower cloud samples'});assert.equal(b.state.phase,'preparing');
 b.sample(frame(100),{...c,signature:'lower cloud samples'});assert.equal(b.state.phase,'warming');
 b.sample(frame(200),{...c,signature:'lower cloud samples'});assert.equal(b.state.phase,'measuring');
 b.sample(frame(220),{...c,signature:'changed again'});assert.equal(b.state.phase,'invalid');
});
test('benchmark can be cancelled without leaving controls locked',()=>{
 const b=createFrameBenchmark();b.start(0,context,{prepareMs:30000});b.cancel();assert.equal(b.state.phase,'invalid');assert.equal(b.state.reason,'Stopped by user');
});
