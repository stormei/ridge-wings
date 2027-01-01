import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {crownBase} from '../src/scenery/vegetation/crown-atlas.js';
import {crownRadiusBits,forestConfigFloats,splitForestViews,createForestVisibility} from '../src/rendering/babylon/forest-visibility.js';

test('fitted bounds cover all packed crowns at both LODs with open-edge spread and lean',t=>{
 const tree=decodeBotanical(inflateSync(readFileSync('public/vegetation/botanical-models.bin')));
 let sum=0;
 for(let kind=0;kind<5;kind++)for(let level=0;level<2;level++)for(let variant=0;variant<4;variant++){
  const mesh=tree(kind,level,variant),p=mesh.attributes.position;
  const limit=(crownRadiusBits(mesh)>>>2)/1024*[1,1.15,1.356,1.356,1.356][kind];
  assert.ok(limit>0&&limit<=2.35);
  sum+=limit;
  const spread=Math.max(1,[.78,.95,1.12,1.12,1.12][kind]*1.21);
  for(let i=0;i<p.count;i++){
   const y=p.getY(i),r=Math.hypot(p.getX(i),p.getZ(i));
   const q=Math.min(1,Math.max(0,(y-.32)/.57)),edge=1-q*q*(3-2*q);
   const lean=Math.abs(y)*Math.hypot(.065,.033);
   assert.ok((r*1.155*(1+.37*edge)*(level?1.045:1)+lean)*spread<=limit);
   const a=y*(1-y);
   for(const shift of crownBase)for(const open of [0,edge]){
    assert.ok(Math.abs(y+(shift-.48*open)*Math.max(0,a)-.23*open*a-.5)+.06*Math.abs(a)<=.55);
   }
  }
 }
 t.diagnostic('Mean horizontal support in crown widths '+(sum/40).toFixed(3)+' (previous 2.35)');
 assert.equal(crownRadiusBits({attributes:{position:{array:[0,2,0]}}}),0);
});

test('split views reserve disjoint slices and preserve source slots up to exact capacity',()=>{
 const words=new Uint32Array(forestConfigFloats);
 for(let i=0;i<40;i++)words.set([i%2?2044:4,120,39-i,6],76+i*4);
 for(const args of [[false,4,9],[true,4,4],[true,4,undefined]]){
  const copy=words.slice();
  assert.equal(splitForestViews(copy,40,...args),false);
  assert.deepEqual(copy,words);
 }
 const over=words.slice();
 over[76]++;
 const original=over.slice();
 assert.equal(splitForestViews(over,40,true,4,9),false);
 assert.deepEqual(over,original);
 assert.equal(splitForestViews(words,40,true,4,9),true);
 let next=0;
 for(let i=0;i<40;i++){
  const k=76+i*4;
  assert.equal(words[k+2]&63,39-i);
  assert.equal(words[k+2]>>>6,next);
  next+=2*words[k];
 }
 assert.equal(next,40*2048);
});

test('one dispatch binds separate main and mirror commands only during reflected frames',t=>{
 const calls=[],groups=[];
 t.mock.method(ComputeShader.prototype,'isReady',()=>true);
 t.mock.method(ComputeShader.prototype,'dispatch',(...args)=>{groups.push(args);return true;});
 const engine={_storageBuffers:[],getCaps:()=>({supportComputeShaders:true}),
  _device:{features:new Set(['indirect-first-instance'])},_renderEncoder:{copyBufferToBuffer(){}},
  createStorageBuffer:size=>({size,underlyingResource:{}}),_releaseBuffer(){},updateStorageBuffer(){},createComputeContext:()=>({})};
 const visibility=createForestVisibility(engine,{dataset:{}},false,true);
 const scene={activeCamera:{view:{m:new Float32Array(16)},projection:{m:new Float32Array(16)},position:{toArray(){}}},renderPassId:4};
 const mirror={active:true,target:{...scene,renderPassId:9}};
 const mesh={forcedInstanceCount:64,forestBinding:{bind(){}},subMeshes:[{indexCount:24,setIndirectDrawBuffer(buffer,offset,id){calls.push([!!buffer,offset,id]);}}]};
 const data={count:2048,stride:16,array:new Float32Array(2048*16),version:1};
 const uniforms=Object.fromEntries(['growth','projection','lodScale','density','halfDensity','rangeEnd'].map(k=>[k,{value:1}]));
 const object={level:1,geometry:{index:{},attributes:{baseHeight:{data}}},material:{uniforms}};
 visibility.add(mesh,object);
 visibility.submit(scene,mirror);
 assert.deepEqual(calls.splice(0),[[true,0,4],[true,800,9]]);
 mirror.active=false;
 visibility.add(mesh,object);
 visibility.submit(scene,mirror);
 assert.deepEqual(calls,[[false,0,4],[false,0,9],[true,0,4]]);
 assert.deepEqual(groups,[[1,2],[1,1]]);
 // Single-stem pages stay indirect when a variant thins out on approach.
 object.level=0;
 object.geometry.template={botanical:true,attributes:{position:{array:[.2,.5,.1]}}};
 for(const count of [4,3,1,4]){
  mesh.forcedInstanceCount=count;
  visibility.add(mesh,object);
  visibility.submit(scene,mirror);
  assert.equal(mesh.forestCompacted,true);
 }
 assert.deepEqual(groups.slice(2),Array(4).fill([1,1]));
 visibility.dispose();
});
