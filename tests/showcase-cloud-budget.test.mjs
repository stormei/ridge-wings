import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudBudget} from '../src/showcase/showcase-cloud-budget.js';
test('cloud budget degrades gradually and stays bounded',()=>{
 const budget=createCloudBudget(),changes=[];
 for(let i=0;i<900;i++){const value=budget.sample(55);if(value!==null)changes.push(value);}
 assert.deepEqual(changes,[.55,.5,.45]);
});
test('recovery requires sustained headroom and never exceeds ceiling',()=>{
 const budget=createCloudBudget(),changes=[];
 for(let i=0;i<1800;i++){const value=budget.sample(33);if(value!==null)changes.push(value);}
 assert.deepEqual(changes,[.65,.7]);
});
test('loading spikes and normal target frames do not lower quality',()=>{
 const budget=createCloudBudget();
 for(let i=0;i<500;i++){assert.equal(budget.sample(i%100===0?1000:38),null);}
});
test('landing clouds can recover to full resolution and still back off on slow frames',()=>{
 const budget=createCloudBudget({initial:.8,ceiling:1});let scale=.8;
 for(let i=0;i<1800;i++)scale=budget.sample(33)??scale;
 assert.equal(scale,1);
 for(let i=0;i<90;i++)scale=budget.sample(55)??scale;
 assert.equal(scale,.95);
});
