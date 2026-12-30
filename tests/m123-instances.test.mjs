import '@babylonjs/core/Materials/standardMaterial.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {syncInstanceStream} from '../src/rendering/babylon/instance-stream.js';
import {syncForestSlot} from '../src/rendering/babylon/forest-visibility.js';
import {createForestBatches,createForestGroup} from '../src/scenery/vegetation/forest-batches.js';
import {createForestBuffers,createForestLayer} from '../src/rendering/babylon/forest.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

for(const [kind,stride] of [['matrix',16],['instanceColor',4]]){
 test(kind+' survives sparse edits, replacement, growth, shrink and reappearance',()=>{
  const state={},writes=[];
  let data,gpu,binds=0;
  const mesh={
   thinInstanceSetBuffer(k,a,s){assert.equal(k,kind);assert.equal(s,stride);binds++;data=a;gpu=a.slice();},
   thinInstancePartialBufferUpdate(k,n,i){
    assert.equal(k,kind);writes.push([i,n]);
    gpu.set(data.subarray(i*stride,(i+n)*stride),i*stride);
   }
  };
  let input=new Float32Array(192*stride).subarray(stride);
  function draw(n,version){
   writes.length=0;
   syncInstanceStream(mesh,state,kind,input,version,n);
   assert.deepEqual(gpu.subarray(0,n*stride),input.subarray(0,n*stride));
   assert.ok(writes.length<=4);
  }
  draw(63,0);
  input[1]=-0;input[50*stride]=7;
  draw(63,1);assert.deepEqual(writes,[[0,1],[50,1]]);
  draw(63,2);assert.equal(writes.length,0);
  input=input.slice();input[12]=1;
  draw(63,2);assert.equal(binds,1);
  draw(3,2);input[50*stride]=9;draw(63,2);
  draw(120,3);assert.equal(binds,2);
  for(let i=0;i<120;i+=12)input[i*stride]+=5;
  draw(120,4);assert.equal(writes.length,4);
 });
}

test('forest banks send separated edits to direct and compute draws without changing row order',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('forest',scene);
 const root=createForestGroup(),pool=createForestBatches(root,Array.from({length:5},()=>({userData:{}})));
 t.after(()=>{pool.dispose();scene.dispose();engine.dispose();});
 const sync=createForestBuffers(scene),row=new Float32Array([0,2,3,14,4,.5,1,.75,.25,.125,1,.5]);
 const record={},gpu=new Float32Array(4096*16);
 let resource={};
 const trees={getBuffer:()=>({underlyingResource:resource}),update(a,offset,length){
  gpu.set(a.subarray(0,length/4),offset/4);
 }};
 function pack(edit){
  pool.a.begin();
  for(let i=0;i<120;i++){
   row[0]=i;
   pool.a.add(1,row,0,edit&&(i===5||i===99)?7:2);
  }
  pool.a.display(true,{batches:0,treeTriangles:0});
  sync(mesh,root.children[0]);
 }
 function submit(expected){
  const b=root.children[0].geometry.buffer;
  assert.equal(syncForestSlot(trees,record,1,b,120),expected);
  assert.deepEqual(gpu.subarray(2048*16,(2048+120)*16),b.array.subarray(0,120*16));
 }
 pack(false);submit(120*64);
 const write=t.mock.method(mesh,'thinInstancePartialBufferUpdate');
 pack(true);submit(128);
 assert.deepEqual(write.mock.calls.map(c=>c.arguments),[['matrix',1,5],['matrix',1,99]]);
 pack(true);submit(0);
 mesh.forestCompacted=true;
 pack(false);submit(128);assert.equal(write.mock.calls.length,2);
 pack(true);pack(false);submit(120*64);
 resource={};gpu.fill(0);submit(120*64);
});

test('direct WebGPU streams keep all fourteen fields, patch at byte offsets and retire with the mesh',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('forest',scene);
 const root=createForestGroup(),pool=createForestBatches(root,Array.from({length:5},()=>({userData:{}})),false,null,true);
 t.after(()=>{pool.dispose();scene.dispose();engine.dispose();});
 const row=Float32Array.from({length:12},(_,i)=>i+.5),sync=createForestBuffers(scene);
 function pack(y){
  pool.a.begin();
  pool.a.add(2,row,0,3,123,.25);
  pool.a.add(2,row,0,y,110,.5);
  pool.a.display(true,{batches:0,treeTriangles:0});
  sync(mesh,root.children[0]);
 }
 pack(4);
 const source=root.children[0].geometry.buffer;
 assert.equal(source.stride,14);
 assert.equal(mesh.forcedInstanceCount,2);
 assert.ok(mesh.hasThinInstances);
 const buffer=mesh.getVertexBuffer('world0').getBuffer();
 for(let i=0;i<4;i++){
  const v=mesh.getVertexBuffer('world'+i);
  assert.equal(v.getBuffer(),buffer);
  assert.equal(v.byteStride,56);assert.equal(v.byteOffset,i*16);
  assert.equal(v.getSize(),i===3?2:4);assert.ok(v.getIsInstanced());
 }
 const write=t.mock.method(engine,'updateDynamicVertexBuffer');
 pack(5);
 assert.equal(write.mock.calls.length,1);
 const [target,data,offset]=write.mock.calls[0].arguments;
 assert.equal(target,buffer);assert.equal(offset,56);
 assert.deepEqual([...data],[row[0],5,...row.slice(2),110,.5]);
 mesh.dispose();
 assert.equal(buffer.references,0);
});

test('compact pages and reference pages agree across local and projected terrain, all LODs and bank reuse',t=>{
 for(const frame of [null,{x:52000,y:581,z:-45000,sx:.984}]){
  const roots=[createForestGroup(),createForestGroup()];
  const pools=roots.map((root,i)=>createForestBatches(root,Array.from({length:5},()=>({userData:{}})),false,frame,i===1));
  t.after(()=>pools.forEach(p=>p.dispose()));
  for(const count of [240,35,201]){
   for(const {a} of pools){
    a.begin();
    for(let i=0;i<count;i++){
     const row=new Float32Array([i,2,3,14,4,.5,1,.75,.25,.125,1,.5]);
     for(let lod=0;lod<5;lod++)a.add(lod,row,0,i/13,123.6,.38);
    }
    a.refreshContact({x:20,z:3},()=>8.5,5);
    a.display(true,{batches:0,treeTriangles:0});
   }
   for(let j=0;j<5;j++){
    const [ref,packed]=roots.map(r=>r.children[j].geometry);
    assert.equal(packed.instanceCount,count);
    const {array,stride}=packed.buffer;
    for(let i=0;i<count;i++){
     assert.deepEqual(array.subarray(i*stride,i*stride+14),ref.buffer.array.subarray(i*16,i*16+14));
     assert.equal(packed.attributes.arrival.getZ(i),0);
     assert.equal(packed.attributes.arrival.getW(i),0);
    }
    ref.buffer.clearUpdateRanges();packed.buffer.clearUpdateRanges();
   }
  }
 }
});

test('hidden bank stages a sealed page once, keeps the current bank and honors later contact changes',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const root={},group=createForestGroup(root),pool=createForestBatches(group,Array.from({length:5},()=>({userData:{}})),false,null,true);
 const renderer={scene,frame:0,policy:{resident:true},materials:{get:()=>scene.defaultMaterial}};
 const layer=createForestLayer(renderer);
 layer.add(group);
 t.after(()=>{layer.dispose();pool.dispose();scene.dispose();engine.dispose();});
 const row=new Float32Array(12);
 function fill(bank,y){
  bank.begin();
  for(let i=0;i<16385;i++){row[0]=i;bank.add(2,row,0,y);}
 }
 function show(bank){
  bank.display(true,{batches:0,treeTriangles:0});
  renderer.frame++;layer.submit(root,{layers:{mask:1}});
 }
 fill(pool.a,1);show(pool.a);pool.a.display(false);
 fill(pool.b,2);show(pool.b);
 const write=t.mock.method(engine,'updateDynamicVertexBuffer');
 fill(pool.a,3);
 pool.a.stage(layer.stage);pool.a.stage(layer.stage);
 assert.equal(write.mock.calls.length,1);
 assert.equal(write.mock.calls[0].arguments[1].length,16384*14);
 assert.deepEqual(scene.meshes.map(m=>m.isVisible),[false,false,true,true]);
 pool.a.refreshContact({x:2,z:0},()=>9,.1);
 pool.b.display(false);show(pool.a);
 assert.equal(write.mock.calls[1].arguments[2],2*56);
 assert.equal(write.mock.calls[1].arguments[1][1],9);
 assert.equal(write.mock.calls[2].arguments[1].length,14);
 assert.equal(write.mock.calls.length,3);
});
