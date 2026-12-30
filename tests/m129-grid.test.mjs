import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {gridLayout,supportsGridThreads,parallelSampler} from '../src/scenery/terrain/grid-parallel.js';
import {gridLane,stackSpace} from '../src/scenery/terrain/grid-lane.js';
import {localSampler} from '../src/scenery/terrain/grid-wasm.js';

const bytes=name=>readFile(new URL('../src/wasm/'+name+'.wasm',import.meta.url));
test('M129 requires an isolated dedicated worker with sufficient concurrency',async()=>{
 const worker={crossOriginIsolated:true,Worker:class {},navigator:{hardwareConcurrency:4},SharedArrayBuffer,Atomics};
 assert.ok(supportsGridThreads(worker));
 for(const override of [{document:{}},{SharedArrayBuffer:undefined},{navigator:{hardwareConcurrency:2}},
  {crossOriginIsolated:false},{Worker:null},{Atomics:{}}]){
  assert.equal(supportsGridThreads({...worker,...override}),false);
 }
 assert.equal(await parallelSampler({dtm10:{}}),null);
});
test('M129 fits both full surveys, rejects malformed or oversized source rasters',()=>{
 const dtm10={width:1601,height:1601,data:{length:1601**2*4}};
 const fine={length:16000000};
 const {axes,low,high}=gridLayout(dtm10,fine);
 assert.equal(axes%8,0);
 assert.ok(low>stackSpace&&high>=low+1601**2*2&&axes>=high+8000000);
 assert.ok(axes+1025*16+1025**2*20<=36*1024*1024);
 assert.equal(gridLayout({...dtm10,width:11},fine),null);
 assert.equal(gridLayout(dtm10,{length:8000000}),null);
 assert.equal(gridLayout({width:5000,height:5000,data:{length:100000000}},fine),null);
});
test('M129 shared instances agree with M116 on odd row splits, including DTM10 edges without DTM1',async()=>{
 const width=9,height=7,n=129;
 const data=Uint8ClampedArray.from({length:4*width*height},(_,i)=>i*19%211);
 const dtm10={data,width,height};
 const module=await WebAssembly.compile(await bytes('grid_parallel'));
 const memory=new WebAssembly.Memory({initial:576,maximum:576,shared:true});
 const a=gridLane(module,memory,false),b=gridLane(module,memory,true);
 const {low,high,axes}=gridLayout(dtm10,null);
 const packed=new Uint16Array(memory.buffer,low,width*height);
 for(let i=0;i<packed.length;i++)packed[i]=256*data[4*i]+data[4*i+1];
 const xs=Float64Array.from({length:n},(_,i)=>16000*i/(n-1)-8000);
 const zs=xs.slice().reverse();
 const xy=new Float64Array(memory.buffer,axes,2*n);
 xy.set(xs);xy.set(zs,n);
 const values=axes+16*n,positions=values+8*n*n;
 const cut=64,offset=cut*n;
 const output=new Float64Array(memory.buffer,values,n*n);
 output.fill(NaN);
 b.rows(low,high,width,height,axes,n,cut,n,values+8*offset,positions+12*offset);
 assert.ok(output.subarray(0,offset).every(Number.isNaN));
 a.rows(low,high,width,height,axes,n,0,cut,values,positions);
 const sample=await localSampler({dtm10},await bytes('grid'));
 const expected=sample(xs,zs);
 assert.deepEqual(output.slice(),expected.values);
 assert.deepEqual(new Float32Array(memory.buffer,positions,n*n*3).slice(),expected.positions);
});
