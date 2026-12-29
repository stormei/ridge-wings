import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {prepareWasmChain} from '../src/scenery/terrain/terrain-wasm.js';
import {prepareTerrainChain} from '../src/scenery/terrain/terrain-morph-kernel.js';
import {terrainBlockBounds} from '../src/scenery/terrain/terrain-block-bounds.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {expandAxes} from '../src/scenery/terrain/terrain-grid-surface.js';

const bytes=await readFile(new URL('../src/scenery/terrain/terrain.wasm',import.meta.url));
const {instance:{exports:kernel}}=await WebAssembly.instantiate(bytes);

function grid(segments,size,focusTreeline){
 const row=segments+1;
 const axes=Float32Array.from({length:row*2},(_,i)=>size*(2*(i%row)/segments-1)+(i<row?.123:-.13));
 const baseHeights=Float32Array.from({length:row*row},(_,i)=>500+810*Math.sin(.037*i)*Math.cos(.11*Math.floor(i/row)));
 return {segments,axes,baseHeights,focusTreeline,bounds:{minX:axes[0],maxX:axes[segments],minZ:axes[row],maxZ:axes.at(-1)}};
}
function compare(input,count){
 const stats={wasmSurfaces:0};
 const actual=prepareWasmChain(kernel,input,stats);
 assert.equal(stats.wasmSurfaces,count);
 const ref=prepareTerrainChain(input);
 for(const [i,surface] of ref.entries()){
  const n=input.surfaces[i].segments;
  if(n>=96&&input.surfaces[i].axes)surface.blocks=terrainBlockBounds(surface.positions,n);
  for(const key of ['positions','normals','blocks']){
   if(surface[key])assert.ok(Buffer.from(surface[key].buffer).equals(Buffer.from(actual[i][key].buffer)),key+' '+n);
  }
  assert.deepEqual(actual[i].box,surface.box);
  assert.deepEqual(actual[i].sphere,surface.sphere);
 }
 return actual;
}
test('Rust worker matches the complete Bjorli grid sequence byte for byte',()=>{
 const result=compare({surfaces:[448,384,320,144,160,320].map((n,i)=>grid(n,45000/(2**i)))},6);
 const before=result[0].positions.slice();
 compare({surfaces:[grid(1,5),grid(97,8),grid(129,2,470),grid(112,1,Infinity)]},4);
 assert.deepEqual(result[0].positions,before);
});
test('external coarse grids, custom holes, flat terrain and clipping preserve M114 results',()=>{
 const parent=grid(40,900);
 const coarse={...parent,positions:prepareTerrainChain({surfaces:[parent]})[0].positions};
 const irregular=grid(24,350);
 irregular.positions=expandAxes(irregular.axes,24);
 delete irregular.axes;
 irregular.index=gridIndices(24).slice(6);
 const flat=grid(96,120);
 flat.baseHeights.fill(0);
 compare({surfaces:[grid(125,990),irregular,grid(64,340,300),flat],coarse},3);
 compare({surfaces:[flat]},1);
});

test('a missing WASM file keeps the JS worker alive and does not refetch every job',async t=>{
 let attempts=0;
 const sent=[];
 t.mock.method(globalThis,'fetch',async()=>{attempts++;return {ok:false};});
 t.mock.method(console,'warn',()=>{});
 const previous=globalThis.self;
 globalThis.self={postMessage:value=>sent.push(value)};
 t.after(()=>{if(previous===undefined)delete globalThis.self;else globalThis.self=previous;});
 await import('../src/scenery/terrain/terrain-morph-worker.js?fallback');
 const input={surfaces:[grid(48,900)]};
 for(let id=0;id<3;id++){
  await self.onmessage({data:{id,input,wasm:id>0}});
  assert.equal(attempts,Math.min(id,1));
  assert.deepEqual(sent[id].result,prepareTerrainChain(input));
  assert.equal(sent[id].stats.wasmSurfaces,0);
 }
 assert.equal(sent[1].stats.wasmFailure,true);
});
