import test from 'node:test';import assert from 'node:assert/strict';
import {createSceneryRefreshGate} from '../src/scenery/scenery-refresh.js';
test('settled scenery never regrounds merely because time passes',()=>{
 const next=createSceneryRefreshGate();assert.ok(next('terrain-a',11,0));
 for(const t of [.75,12,24,1000])assert.equal(next('terrain-a',11,t),null);
});
test('new terrain and late assets independently trigger grounding',()=>{
 const next=createSceneryRefreshGate();next('a',4,0);
 assert.deepEqual(next('a',11,.1),{terrainChanged:false,assetsChanged:true});
 assert.deepEqual(next('b',11,.2),{terrainChanged:true,assetsChanged:false});
 assert.equal(next('b',11,30),null);
});
test('untracked preview terrain retains timed fallback',()=>{
 const next=createSceneryRefreshGate();next(undefined,11,0);assert.equal(next(undefined,11,.2),null);assert.ok(next(undefined,11,1));
});
