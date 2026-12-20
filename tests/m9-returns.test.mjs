import test from 'node:test';
import assert from 'node:assert/strict';
import {windows} from '../scripts/m9-returns.mjs';

function row(leg){
 return {leg,gaps:Array(1800).fill(16),resources:{meshesRemoved:leg+3}};
}
test('the approach window is half-open on the return only',()=>{
 const a=row(0),b=row(1);
 a.gaps[948]=51;
 b.gaps.splice(947,8,101,20,50,100,16,16,101,101);
 const report=windows([a,b]);
 assert.deepEqual([report.near.frames,report.near.over20,report.near.over50,report.near.over100],[6,3,2,1]);
 assert.equal(report.other.frames,3594);
 assert.equal(report.other.over50,3);
 assert.equal(report.delayedReturns,1);
 assert.equal(report.hidden,null);
 assert.equal(report.removals,1);
});
test('reject incomplete, reversed and invalid legs',()=>{
 const a=row(0),b=row(1);
 assert.throws(()=>windows([a]));
 assert.throws(()=>windows([b,a]));
 b.gaps[948]=NaN;
 assert.throws(()=>windows([a,b]));
});
