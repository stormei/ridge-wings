import test from 'node:test';
import assert from 'node:assert/strict';
import {createLandCoverIndex} from '../src/scenery/bjorli/bjorli-scenery.js';

test('row-indexed land cover preserves priority and exact boundary crossings',()=>{
 const forest=[[-350,-800],[400,-800],[400,800],[-350,800]];
 const urban=[[-10,-320],[10,-320],[10,0],[-10,0]];
 const field=[[0,0],[100,0],[200,640],[100,320],[0,640]];
 const lookup=createLandCoverIndex({landCover:{forest:[forest],urban:[urban],agriculture:[field]}});
 assert.equal(lookup(1,-320),6);
 assert.equal(lookup(0,0),4);
 assert.equal(lookup(50,320),4);
 assert.equal(lookup(100,440),1);
 assert.equal(lookup(-350,-800),1);
 assert.equal(lookup(-351,-800),0);
 assert.equal(lookup(399,799),1);
 assert.equal(lookup(400,799),0);
 assert.equal(lookup(0,800),0);
});
