import test from 'node:test';
import assert from 'node:assert/strict';
import {WaterBallast} from '../src/flight/water-ballast.js';

test('ballast loads symmetrically and writes the five real tank masses',()=>{
 const b=new WaterBallast(),values=new Map();b.load(190,12);b.step(0,(k,v)=>values.set(k,v));
 assert.deepEqual(b.tanks,[40,55,55,40,12]);assert.equal(b.total,202);
 assert.ok(Math.abs(values.get('inertia/pointmass-weight-lbs[5]')/2.20462262185-40)<1e-8);
 assert.equal(values.get('fcs/water-ballast-valve-cmd'),0);
});
test('dump conserves mass at 60 wing + 3 tail litres/minute, closes and stops at empty',()=>{
 const b=new WaterBallast();b.load(100,5);b.open=true;
 for(let i=0;i<120*60;i++)b.step(1/120,()=>{});
 assert.ok(Math.abs(b.total-42)<1e-7);assert.ok(Math.abs(b.tanks[0]-b.tanks[3])<1e-8);
 b.open=false;const before=b.total;b.step(10,()=>{});assert.equal(b.total,before);
 b.open=true;b.step(1000,()=>{});assert.equal(b.total,0);assert.equal(b.open,false);assert.ok(b.tanks.every(v=>v>=0));
 b.load(20,1);assert.equal(b.total,21);assert.equal(b.open,false);
});
