import test from 'node:test';
import assert from 'node:assert/strict';
import {syncForestSlot} from '../src/rendering/babylon/forest-visibility.js';
import {createFarForest} from '../src/rendering/babylon/forest-far.js';

test('56-byte billboard slots preserve adjacent pages through correction, append and reassignment',()=>{
 const bytes=16384*56,record={},writes=[];
 let resource={};
 const storage={getBuffer:()=>({underlyingResource:resource}),update(array,offset,length){
  assert.ok(array.byteLength>=length);
  writes.push([offset,length,array[0]]);
 }};
 const buffer={stride:14,array:new Float32Array(16384*14),version:1};
 const sync=count=>syncForestSlot(storage,record,2,buffer,count,bytes);
 assert.equal(sync(512),512*56);
 assert.equal(sync(512),0);
 buffer.array[14]=47;
 buffer.array[512*14]=6;
 buffer.version++;
 buffer.delta={from:1,to:2,ranges:[{start:14,count:14},{start:512*14,count:14*3}]};
 assert.equal(sync(515),4*56);
 assert.deepEqual(writes,[[2*bytes,512*56,0],[2*bytes+56,56,47],[2*bytes+512*56,3*56,6]]);
 resource={};
 assert.equal(sync(515),515*56);
 buffer.version=4;
 buffer.delta={from:3,to:4,ranges:[{start:14,count:14}]};
 assert.equal(sync(515),515*56);
 assert.equal(syncForestSlot(storage,record,2,{...buffer},515,bytes),515*56);
});

test('distant forest rejects unsupported layouts, shadow pages, extra views and mixed LOD settings',()=>{
 const far=createFarForest({},{}),mesh={forcedInstanceCount:256,subMeshes:[{setIndirectDrawBuffer(){}}]};
 const uniforms=Object.fromEntries(['growth','lodScale','projection','density','halfDensity','rangeEnd'].map(k=>[k,{value:1}]));
 const page={level:2,geometry:{buffer:{stride:14,count:16384}},material:{uniforms}};
 far.add(mesh,page,true);
 far.add(mesh,{...page,level:4});
 far.add(mesh,{...page,geometry:{buffer:{stride:16,count:16384}}});
 far.add({...mesh,forcedInstanceCount:16385},page);
 assert.equal(far.pending,0);
 far.add(mesh,page);
 far.add(mesh,{...page,material:{uniforms:{...uniforms,growth:{value:2}}}});
 assert.equal(far.pending,1);
 for(let i=0;i<12;i++)far.add({...mesh},{...page,level:3});
 assert.equal(far.pending,8);
 far.submit(null);
 assert.equal(far.pending,0);
 far.dispose();
});
