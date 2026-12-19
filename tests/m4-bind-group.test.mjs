import test from 'node:test';
import assert from 'node:assert/strict';
import {createBindGroupBudget} from '../src/rendering/babylon/bind-group-budget.js';

test('retire lookup generations only above budget on a sole live WebGPU engine',()=>{
 const engine={isWebGPU:true},other={isWebGPU:true};
 const engines=[engine,other];
 const cache={NumBindGroupsCreatedTotal:9000,ResetCache(){this.NumBindGroupsCreatedTotal=0;}};
 const budget=createBindGroupBudget(engine,cache,engines);
 budget.beginFrame();
 engines.splice(0,1);
 budget.beginFrame();
 assert.equal(budget.stats.resets,0);
 engines.push(engine);
 other.isWebGPU=false;
 cache.NumBindGroupsCreatedTotal=8191;
 budget.beginFrame();
 assert.equal(budget.stats.resets,0);
 cache.NumBindGroupsCreatedTotal++;
 budget.beginFrame();
 budget.beginFrame();
 assert.deepEqual(budget.stats,{resets:1,retiredCreations:8192,createdSinceReset:0});
 cache.NumBindGroupsCreatedTotal=10000;
 budget.beginFrame();
 assert.deepEqual(budget.stats,{resets:2,retiredCreations:18192,createdSinceReset:0});
});
