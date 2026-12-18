import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainTileLoader} from '../src/scenery/terrain/terrain-tile-loader.js';

function fixture(){
 const sent=[],retried=[];
 const worker={postMessage:message=>sent.push(message),terminate(){this.closed=true;}};
 const loader=createTerrainTileLoader(async(...args)=>{retried.push(args);return args[0];},()=>worker);
 return {sent,retried,worker,loader,respond:data=>worker.onmessage({data})};
}

test('tile decoding matches out-of-order results and preserves HTTP errors for parent imagery',async()=>{
 const {sent,loader,respond,retried}=fixture(),{signal}=new AbortController();
 const first=loader.load('z18',signal,false),second=loader.load('z16',signal,true);
 const image={width:256};
 assert.equal(sent[1].speculative,true);
 respond({id:sent[1].id,image});
 respond({id:sent[0].id,error:'blank',status:404});
 await assert.rejects(first,{status:404});
 assert.equal(await second,image);
 assert.equal(loader.stats.decoded,1);
 assert.equal(retried.length,0);
 loader.dispose();
});

test('cancelled predictions release late images without losing a new demand for the same tile',async()=>{
 const {sent,loader,respond}=fixture(),old=new AbortController();
 const pending=loader.load('tile',old.signal,true);
 old.abort();
 await assert.rejects(pending,{name:'AbortError'});
 assert.deepEqual(sent[1],{id:sent[0].id,cancel:true});
 const fresh=loader.load('tile',new AbortController().signal,false);
 let closed=false;
 respond({id:sent[0].id,image:{close(){closed=true;}}});
 assert.ok(closed);
 respond({id:sent[2].id,image:{width:256}});
 assert.equal((await fresh).width,256);
 loader.dispose();
});

test('worker failure retries outstanding tiles with their original signals and priorities',async()=>{
 const {loader,worker,sent,retried,respond}=fixture(),{signal}=new AbortController();
 const first=loader.load('image',signal,false);
 respond({id:sent[0].id});
 assert.equal(await first,'image');
 const second=loader.load('predict',signal,true),third=loader.load('height',signal,false);
 worker.onerror({});
 assert.deepEqual(await Promise.all([second,third]),['predict','height']);
 assert.equal(await loader.load('next',signal,false),'next');
 assert.deepEqual(retried,[['image',signal,false],['predict',signal,true],['height',signal,false],['next',signal,false]]);
 assert.ok(worker.closed);
});

test('disposing an active tile worker cancels remaining loads without retry',async()=>{
 const {loader,worker,retried}=fixture();
 const pending=loader.load('tile',new AbortController().signal,false);
 loader.dispose();
 await assert.rejects(pending,{name:'AbortError'});
 assert.ok(worker.closed);
 assert.equal(retried.length,0);
});
