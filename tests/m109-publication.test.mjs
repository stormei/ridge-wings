import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

test('retired terrain requests release their wait without spending the live grant',async()=>{
 const b=createFlightFrameBudget({dataset:{}},{page:new EventTarget(),now:()=>0});
 b.terrain(16);
 let stale=false;
 const old=b.terrain(12,false,()=>stale);
 const live=b.terrain(14);
 stale=true;
 b.begin();b.finish();
 await Promise.all([old,live]);
 assert.equal(b.stats.obsoleteTerrain,1);
 assert.equal(b.stats.deadline,0);
 b.begin();b.finish();
 assert.equal(b.renderedUploads,1);
 b.dispose();
});
