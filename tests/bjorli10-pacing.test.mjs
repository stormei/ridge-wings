import test from 'node:test';
import assert from 'node:assert/strict';
import {intervals,evaluateFlight} from '../scripts/bjorli10-pacing.mjs';
const high='1280x800 / 1280x800',low='1152x720 / 1280x800';
test('full native 60 Hz trace includes all three legs',()=>{
 const gaps=Array(3780).fill(1000/60);
 const r=evaluateFlight(gaps,gaps.map(()=>high),'native');
 assert.ok(r.passed);assert.equal(r.legs.length,3);assert.equal(r.cuts.length,2);
});
test('localized misses fail the rolling window even with a good average',()=>{
 const gaps=Array(11000).fill(16.7);
 gaps.fill(33.4,3200,3230);
 const r=evaluateFlight(gaps,gaps.map(()=>high),'native');
 assert.ok(r.checks.fps&&!r.checks.rolling&&!r.passed);
 assert.equal(r.total.streak,30);
});
test('all frames count toward resolution, including brief floor violations',()=>{
 const gaps=Array(3800).fill(16.7),sizes=gaps.map(()=>high);
 sizes[0]=low;
 assert.ok(evaluateFlight(gaps,sizes,'adaptive').passed);
 assert.ok(!evaluateFlight(gaps,sizes,'native').passed);
 sizes[1]='off';
 assert.ok(!evaluateFlight(gaps,sizes,'adaptive').passed);
 assert.throws(()=>intervals([0]));
});
