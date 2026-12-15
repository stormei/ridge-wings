import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkSlice} from '../src/scenery/scenery-work-slice.js';
test('streamed terrain yields at the CPU budget and resets after yielding',async()=>{
 let time=0,yields=0;
 const slice=createWorkSlice({budgetMs:2,now:()=>time,yieldWork:async()=>{yields++;time+=20;}});
 time=1;assert.equal(slice(),undefined);assert.equal(yields,0);
 time=3;await slice();assert.equal(yields,1);
 time=24;assert.equal(slice(),undefined);
 time=26;await slice();assert.equal(yields,2);
});
