import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanBallastLoading,loadBallastLoading,saveBallastLoading} from '../src/flight/ballast-settings.js';
test('loading stays inside tank and simulated gross mass limits',()=>{
 assert.deepEqual(cleanBallastLoading({wing:190,tail:12}),{wing:160,tail:12});
 assert.deepEqual(cleanBallastLoading({wing:-5,tail:Infinity}),{wing:0,tail:0});
 assert.deepEqual(cleanBallastLoading(null),{wing:0,tail:0});
});
test('saved loading persists for the next flight',()=>{
 const values=new Map();globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 saveBallastLoading({wing:100,tail:2});
 assert.deepEqual(loadBallastLoading(),{wing:100,tail:2});
 delete globalThis.localStorage;
 assert.deepEqual(loadBallastLoading(),{wing:0,tail:0});
});
