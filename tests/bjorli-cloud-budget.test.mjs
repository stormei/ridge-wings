import test from 'node:test';import assert from 'node:assert/strict';
import {applyBjorliCloudBudget} from '../src/scenery/bjorli/bjorli-cloud-budget.js';
test('local budget bounds ray work while retaining morphology and weather',()=>{
 const e={clouds:{maxRayDistance:90000,minStepSize:25,maxStepSize:240,maxIterationCount:580,maxIterationCountToGround:3,maxIterationCountToSun:4,shapeAmount:1},coverage:.38,altitude:1600};
 applyBjorliCloudBudget(e);assert.equal(e.clouds.maxIterationCount,300);assert.equal(e.clouds.maxIterationCountToGround,0);assert.equal(e.clouds.maxIterationCountToSun,2);assert.equal(e.clouds.shapeAmount,1);assert.equal(e.coverage,.38);assert.equal(e.altitude,1600);
});
test('already cheaper presets do not gain more ray work',()=>{
 const e={clouds:{maxRayDistance:20000,minStepSize:100,maxStepSize:1040,maxIterationCount:200,maxIterationCountToGround:0,maxIterationCountToSun:1}};
 applyBjorliCloudBudget(e);assert.equal(e.clouds.maxIterationCount,200);assert.equal(e.clouds.maxIterationCountToSun,1);assert.equal(e.clouds.maxIterationCountToGround,0);
});
