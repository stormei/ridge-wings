import test from 'node:test';
import assert from 'node:assert/strict';
import {departureRings,refinementRings,parentImagery,withinLocalDtm} from '../src/scenery/terrain/terrain-departure.js';

const rings=()=>[18,17,16,15,14,13,12].map(zoom=>({zoom,checkMs:1500,lastCheck:0}));
test('Bjorli launches with coverage from near ground to horizon, and fills both gaps independently',()=>{
 const layers=rings(),first=departureRings(layers);
 assert.deepEqual(first.map(r=>r.zoom),[18,16,12]);
 for(const r of first)Object.assign(r,{mesh:{},lastCheck:100});
 const next=refinementRings(layers,500);
 assert.deepEqual(next.map(r=>r.zoom),[17,14]);
 next[0].loading=true;
 Object.assign(next[1],{mesh:{},lastCheck:500});
 assert.deepEqual(refinementRings(layers,750).map(r=>r.zoom),[13]);
 assert.deepEqual(refinementRings(layers,1800).map(r=>r.zoom),[18,16,12,13]);
 next[0].loading=false;
 next[0].lastCheck=1800;
 assert.ok(refinementRings(layers,1850).some(r=>r.zoom===15));
 assert.ok(refinementRings(layers,3500).includes(next[0]));
});
test('local DEM substitution does not skip tiles that extend outside coverage',()=>{
 const origin={lat:62,lon:8};
 assert.ok(withinLocalDtm(origin,62.05,7.9,61.95,8.1,8000));
 assert.ok(!withinLocalDtm(origin,62.05,7.8,61.95,8.1,8000));
 assert.ok(!withinLocalDtm(origin,62.05,7.9,61.9,8.1,8000));
});
test('a missing image takes the correct quadrant from the nearest available parent',async()=>{
 const input=[],images=[],parent={width:256,height:256};
 await parentImagery({drawImage(...args){images.push(args);}},async(...args)=>{
  input.push(args);if(input.length===1)throw Error('404');return parent;
 },18,107,65,512,0);
 assert.deepEqual(input,[[17,53,32],[16,26,16]]);
 assert.deepEqual(images,[[parent,192,64,64,64,512,0,256,256]]);
});
