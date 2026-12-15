import test from 'node:test';import assert from 'node:assert/strict';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';
test('DTM1 decodes metric pixel centres and blends continuously to fallback',()=>{
 const data=new Uint8Array(2000*2000*4),encoded=6500;
 for(let i=0;i<data.length;i+=4){data[i]=encoded>>8;data[i+1]=encoded&255;}
 assert.equal(sampleDtm1Grid(data,0,0,500),550);
 assert.equal(sampleDtm1Grid(data,1000,0,500),500);
 assert.equal(sampleDtm1Grid(null,0,0,500),500);
 assert.ok(Math.abs(sampleDtm1Grid(data,999.49,0,500)-500)<.00001);
 assert.equal(sampleDtm1Grid(data,939.5,0,500),525);
});
