import test from 'node:test';import assert from 'node:assert/strict';
import {chooseArcusLod,arcusFlexUpdateHz} from '../src/aircraft/arcus/arcus-motion-policy.js';
test('LOD dead bands prevent threshold flicker while cockpit always selects highest detail',()=>{
 for(const d of [55,59,60,64,65])assert.equal(chooseArcusLod(d,0),0);
 for(const d of [55,59,60,64,65])assert.equal(chooseArcusLod(d,1),1);
 assert.equal(chooseArcusLod(66,0),1);assert.equal(chooseArcusLod(53,1),0);
 assert.equal(chooseArcusLod(197,1),1);assert.equal(chooseArcusLod(198,1),2);
 assert.equal(chooseArcusLod(163,2),2);assert.equal(chooseArcusLod(161,2),1);
 assert.equal(chooseArcusLod(1000,2,true),0);assert.equal(chooseArcusLod(10,2),0);
});
test('flex upload rates scale down with visual distance',()=>{
 assert.equal(arcusFlexUpdateHz(0),30);assert.equal(arcusFlexUpdateHz(1),15);assert.equal(arcusFlexUpdateHz(2),8);
 assert.equal(arcusFlexUpdateHz(0,4),15);
});
