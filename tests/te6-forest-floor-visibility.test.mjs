import test from 'node:test';
import assert from 'node:assert/strict';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {boundedFloor,createForestVisibility} from '../src/rendering/babylon/forest-visibility.js';
import {forestFloorGeometry} from '../src/scenery/vegetation/forest-floor.js';

test('forest floor bounds cover stock compact tufts, gravel and leaf litter only within the supported envelope',()=>{
 for(const kind of [7,8,9])for(const variant of [0,1,2]){
  assert.equal(boundedFloor(forestFloorGeometry(kind,variant,true,true,true)),true);
 }
 for(const point of [[0,1.51,0],[.8,0,.8],[NaN,.5,0]]){
  assert.equal(boundedFloor({attributes:{position:{array:point}}}),false);
 }
});

test('crowns keep first access to shared slots even when floor pages arrive first',t=>{
 const groups=[];
 t.mock.method(ComputeShader.prototype,'isReady',()=>true);
 t.mock.method(ComputeShader.prototype,'dispatch',n=>{groups.push(n);return true;});
 const engine={_storageBuffers:[],getCaps:()=>({supportComputeShaders:true}),
  _device:{features:new Set(['indirect-first-instance'])},_renderEncoder:{copyBufferToBuffer(){}},
  createStorageBuffer:size=>({size,underlyingResource:{}}),_releaseBuffer(){},updateStorageBuffer(){},createComputeContext:()=>({})};
 const visibility=createForestVisibility(engine,{dataset:{}},false,true);
 t.after(()=>visibility.dispose());
 const scene={activeCamera:{view:{m:new Float32Array(16)},projection:{m:new Float32Array(16)},position:{toArray(){}}},renderPassId:4};
 const uniforms=Object.fromEntries(['growth','projection','lodScale','density','halfDensity','rangeEnd'].map(k=>[k,{value:1}]));
 function add(level){
  const mesh={forcedInstanceCount:128,forestBinding:{bind(){}},subMeshes:[{indexCount:24,setIndirectDrawBuffer(){}}]};
  const count=level?2048:1024;
  const data={count,stride:16,array:new Float32Array(count*16),version:1};
  const template={botanical:!!level,attributes:{position:{array:[.2,.5,.1]}}};
  visibility.add(mesh,{level,geometry:{template,index:{},attributes:{baseHeight:{data}}},material:{userData:{botanical:true},uniforms}});
  return mesh;
 }
 const floor=Array.from({length:8},()=>add(0));
 const crowns=Array.from({length:38},()=>add(1));
 visibility.submit(scene);
 assert.ok(crowns.every(mesh=>mesh.forestCompacted));
 assert.equal(floor.filter(mesh=>mesh.forestCompacted).length,2);
 add(0);
 visibility.submit(scene);
 assert.deepEqual(groups,[40,1]);
});
