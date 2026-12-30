import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createForestBinding,forestOutputFlags,forestOutputSupported} from '../src/rendering/babylon/forest-output.js';
import {createFlightGpu} from '../src/rendering/babylon/flight-gpu.js';

test('direct binding requires enabled device support and vertex usage',()=>{
 const engine={_device:{features:new Set()}};
 assert.equal(forestOutputSupported(engine,true),false);
 engine._device.features.add('indirect-first-instance');
 assert.equal(forestOutputSupported(engine,false),false);
 assert.equal(forestOutputSupported(engine,true),true);
 assert.equal(forestOutputFlags(false),3);
 assert.ok(forestOutputFlags(true)&Constants.BUFFER_CREATIONFLAG_VERTEX);
});

for(const stride of [14,16])test('borrowed '+stride*4+' byte rows survive mesh disposal, fallback and replacement',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),buffer={stride,array:new Float32Array(stride*20)};
 t.after(()=>{scene.dispose();engine.dispose();});
 const make=()=>{
  const mesh=new Mesh('Forest LOD 1',scene);
  new Geometry(Geometry.RandomId(),scene).applyToMesh(mesh);
  return {mesh,binding:createForestBinding(mesh,buffer)};
 };
 const {mesh,binding}=make(),other=make();
 const stats={forestUploadBytes:0};
 scene.flightBudget={world:{stats}};
 let resource=engine.createVertexBuffer(buffer.array);
 const source={getBuffer:()=>resource},refs=resource.references;
 binding.bind(source);other.binding.bind(source);
 for(let i=0;i<4;i++){
  const v=mesh.getVertexBuffer('world'+i);
  assert.equal(v.getBuffer(),resource);
  assert.equal(v.byteOffset,i*16);
  assert.equal(v.byteStride,stride*4);
  assert.equal(v.getSize(),i===3?stride-12:4);
  assert.ok(v.getIsInstanced());
 }
 const first=mesh.getVertexBuffer('world0');
 binding.bind(source);
 assert.equal(mesh.getVertexBuffer('world0'),first);
 other.mesh.dispose();
 assert.equal(resource.references,refs);
 binding.bind(null);
 const local=binding.privateStream;
 assert.notEqual(local.getBuffer(),resource);
 binding.bind(null);assert.equal(binding.privateStream,local);
 assert.equal(stats.forestUploadBytes,buffer.array.byteLength);
 binding.bind(source);
 assert.equal(binding.privateStream,null);
 assert.equal(resource.references,refs);
 resource=engine.createVertexBuffer(buffer.array);
 binding.bind(source);
 assert.equal(mesh.getVertexBuffer('world0').getBuffer(),resource);
 mesh.dispose();
 assert.equal(resource.references,refs);
});

test('profile deduplicates delayed timestamps, shared buffers and tracks actual copy traffic',()=>{
 const storage={uniqueId:1,capacity:100},privatePage={uniqueId:2,capacity:20};
 const engine={enableGPUTimingMeasurements:true,_storageBuffers:[{getBuffer:()=>storage}]};
 const canvas={},gpu=createFlightGpu(engine,canvas);
 const counter={current:0,count:1};
 gpu.compute({name:'far',gpuTimeInFrame:{counter}});
 const meshes=[storage,storage,privatePage].map(b=>({name:'Forest LOD 2',getVertexBuffer:()=>({getBuffer:()=>b})}));
 const scene={meshes,customRenderTargets:[]};
 gpu.sample(scene);gpu.sample(scene);
 counter.count++;counter.current=250000;
 gpu.sample(scene);
 gpu.transfer('near',640,false);gpu.transfer('far',560,true);
 const data=canvas.flightGpu.snapshot();
 assert.deepEqual(data.passes['compute/far'],{count:2,medianMs:0,p95Ms:.25});
 assert.equal(data.allocations.liveBytes,120);
 assert.equal(data.allocations.privateForestBytes,20);
 assert.equal(data.traffic.near.copies,1);
 assert.equal(data.traffic.near.copiedBytes,640);
 assert.equal(data.traffic.far.copies,0);
 assert.equal(data.traffic.far.bypassedBytes,560);
 canvas.flightGpu.reset();
 gpu.sample(scene);
 assert.deepEqual(canvas.flightGpu.snapshot().passes,{});
 gpu.dispose();assert.equal(canvas.flightGpu,undefined);
});

test('GPU diagnostics separate billboard and near draws and record scheduled overlap',()=>{
 const canvas={},gpu=createFlightGpu({},canvas);
 const scene={meshes:[],flightGraph:{role:t=>t.name},customRenderTargets:[{name:'filter'},{name:'water'}]};
 const meshes=['Forest LOD 0','Forest LOD 1','Forest LOD 2','Forest LOD 3','Forest shadows','Terrain'].map(name=>({name}));
 for(const mode of ['near','far']){
  canvas.flightGpu.omit(mode);
  const landscape={renderList:[...meshes]};
  gpu.sample(scene,landscape);
  assert.deepEqual(landscape.renderList,mode==='near'?meshes.slice(2):[...meshes.slice(0,2),...meshes.slice(4)]);
 }
 assert.equal(gpu.snapshot().workload.both.scheduled,2);
 assert.equal(gpu.snapshot().workload.both.intervals,1);
 gpu.reset();
 assert.deepEqual(gpu.snapshot().workload,{});
 gpu.dispose();
});
