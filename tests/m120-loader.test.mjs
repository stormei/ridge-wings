import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKernel} from '../src/wasm/kernel.js';

test('kernels load once, isolate traps and retain JS fallback for missing or invalid modules',async t=>{
 const url=new URL('../src/wasm/visibility.wasm',import.meta.url);
 const bytes=await readFile(url);
 const warning=t.mock.method(console,'warn',()=>{});
 const network=t.mock.method(globalThis,'fetch',async()=>({ok:false,status:404}));
 const missing=createKernel(url),bad=createKernel(url),working=createKernel(url);
 assert.equal(missing.run(()=>1),null);
 assert.equal(await missing.load(),null);
 assert.equal(await missing.load(),null);
 assert.equal(network.mock.callCount(),1);
 assert.equal(await bad.load(new Uint8Array(8)),null);
 const [a,b]=await Promise.all([working.load(bytes),working.load(bytes)]);
 assert.equal(a,b);
 assert.equal(working.run(w=>w.memory.buffer.byteLength),working.stats.bytes);
 assert.equal(working.run(()=>{throw new WebAssembly.RuntimeError('fixture');}),null);
 assert.equal(working.run(()=>1),null);
 assert.equal(working.current,null);
 assert.equal(warning.mock.callCount(),3);
});

test('a stalled kernel download falls back without blocking subsequent jobs',async t=>{
 t.mock.method(console,'warn',()=>{});
 const controller=new AbortController();
 const timeout=t.mock.method(AbortSignal,'timeout',()=>controller.signal);
 const network=t.mock.method(globalThis,'fetch',(_,options)=>new Promise((_,reject)=>{
  options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
 }));
 const kernel=createKernel(new URL('../src/wasm/grid.wasm',import.meta.url));
 const load=kernel.load();
 controller.abort();
 assert.equal(await load,null);
 assert.equal(timeout.mock.calls[0].arguments[0],3000);
 assert.equal(await kernel.load(),null);
 assert.equal(network.mock.callCount(),1);
 assert.ok(kernel.stats.failed);
});
