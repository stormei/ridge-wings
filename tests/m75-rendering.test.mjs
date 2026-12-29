import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundStyle} from '../src/scenery/airfield/ground.js';
import {buildingBox} from '../src/scenery/building-finish.js';
import {packSceneryCasters} from '../src/rendering/babylon/scenery-shadows.js';
import {batchStaticProp} from '../src/scenery/bjorli/static-batches.js';
import {uniformRange} from '../src/rendering/babylon/uniform-range.js';
import {reuseRiverCapture,selectWater} from '../src/rendering/babylon/lake-mirror.js';

test('uniform writes preserve all bits and use byte offsets into each allocation',()=>{
 const cache=new WeakMap(),buffer={underlyingResource:{}};
 const data=new Float32Array(520).subarray(4,516);
 const words=new Uint32Array(data.buffer,data.byteOffset,data.length);
 const gpu=words.slice();
 assert.equal(uniformRange(cache,buffer,data),null);
 assert.equal(uniformRange(cache,buffer,data),false);
 for(const [first,last] of [[0,511],[20,20],[511,511],[7,300]]){
  words[first]^=0x80000000;
  words[last]^=0x7fc00001;
  const result=uniformRange(cache,buffer,data);
  assert.equal(result.offset,first*4);
  assert.equal(result.values.length,last-first+1);
  gpu.set(new Uint32Array(result.values.buffer,result.values.byteOffset,result.values.length),result.offset/4);
  assert.deepEqual(gpu,words);
  assert.equal(uniformRange(cache,buffer,data),false);
 }
 // A partial upload and a replacement allocation each require a fresh copy.
 assert.equal(uniformRange(cache,buffer,data,4,16),null);
 assert.equal(uniformRange(cache,buffer,data),null);
 buffer.underlyingResource={};
 assert.equal(uniformRange(cache,buffer,data),null);
 assert.equal(uniformRange(cache,buffer,data.subarray(0,8)),null);
 assert.equal(uniformRange(cache,buffer,data),null);
});

test('only distant stable river views can reuse a capture',()=>{
 const c=new PilotCamera(60,1.6,.1,80000);
 c.position.y=40;c.updateMatrixWorld();
 const previous={world:{elements:c.world.m.slice()},xScale:c.projectionMatrix.elements[0],yScale:c.projectionMatrix.elements[5],nearest:600,time:0,level:5};
 const candidate={level:5,river:true};
 const valid=()=>reuseRiverCapture(previous,candidate,600,c,160);
 c.position.x=3;c.updateMatrixWorld();
 assert.ok(valid());
 assert.ok(!reuseRiverCapture(previous,candidate,100,c,160));
 assert.ok(!reuseRiverCapture(previous,candidate,600,c,201));
 assert.ok(!reuseRiverCapture(previous,null,600,c,160));
 assert.ok(!reuseRiverCapture(previous,{level:5,river:false},600,c,160));
 assert.ok(!reuseRiverCapture(previous,{level:6,river:true},600,c,160));
 sample.xyz(c,0,0,.05);c.updateMatrixWorld();assert.ok(!valid());
 sample.xyz(c,0,0,0);c.position.x=10;c.updateMatrixWorld();assert.ok(!valid());
 c.position.x=0;c.updateMatrixWorld();c.fov=2*Math.atan(Math.tan(c.fov*Math.PI/360)/2)*180/Math.PI;c.updateProjectionMatrix();assert.ok(!valid());
});

test('water coverage resets and accounts for closer sampled water',()=>{
 const c=new PilotCamera(70,1.6,.1,80000);
 c.position.y=5;c.updateMatrixWorld();
 const coverage={};
 const q=selectWater(c,()=>null,(x,z)=>z<-400?0:null,null,coverage);
 assert.ok(q.river&&coverage.nearest>400);
 selectWater(c,()=>0,null,null,coverage);
 assert.ok(coverage.nearest<20);
 selectWater(c,()=>null,null,null,coverage);
 assert.equal(coverage.nearest,Infinity);
});

test('static batching keeps vertices and UVs through independent holder motion',()=>{
 const root=new GroundPart(),nested=new GroundPart();
 root.add(nested);root.rotation.y=1.2;nested.position.x=3;nested.rotation.x=.3;
 const geo=buildingBox(),mat=groundStyle();
 const first=new GroundPart(geo,mat),second=new GroundPart(geo,mat);
 second.position.z=6;second.scale.set(1,3,2);nested.add(first);nested.add(second);
 const excluded=Array.from({length:4},()=>new GroundPart(geo,mat));
 excluded[0].scale.x=-1;
 excluded[1].material=groundStyle({transparent:true});
 excluded[2].receiveShadow=true;
 excluded[3].visible=false;
 for(const part of excluded)root.add(part);
 batchStaticProp(root);
 const batch=root.children.at(-1);
 assert.equal(batch.material,mat);
 assert.ok(first.residentProp&&second.residentProp&&batch.residentProp);
 assert.equal(batch.geometry.index.count,geo.index.count*2);
 assert.ok(!first.visible&&!second.visible);
 assert.deepEqual(excluded.map(o=>o.visible),[true,true,true,false]);
 root.position.set(30,2,100);root.traverse(p=>p.updateWorld(p.parent?.world??Matrix.IdentityReadOnly));
 for(const [i,mesh] of [first,second].entries()){
  const {position,uv}=geo.attributes;
  for(let j=0;j<position.count;j++){
   const k=i*position.count+j;
   const world=Vector3.TransformCoordinates(Vector3.FromArray(position.array,3*j),mesh.world);
   const merged=Vector3.TransformCoordinates(Vector3.FromArray(batch.geometry.attributes.position.array,3*k),batch.world);
   assert.ok(Vector3.Distance(world,merged)<1e-5);
   assert.equal(batch.geometry.attributes.uv.getX(k),uv.getX(j));
   assert.equal(batch.geometry.attributes.uv.getY(k),uv.getY(j));
  }
 }
});

test('colour batches retain individual shadow thresholds and invalidate only on real changes',()=>{
 const root=new GroundPart(),material=groundStyle(),eye=new Vector3(),cache={};
 for(const x of [3,5,12,1300]){
  const part=new GroundPart(buildingBox(),material);
  part.position.x=x;
  part.castShadow=true;
  if(x===12)part.scale.setAll(.05);
  root.add(part);
 }
 const original=packSceneryCasters([root],eye);
 assert.equal(original.count,2);
 batchStaticProp(root);
 const pack=()=>packSceneryCasters([root],eye,null,cache);
 assert.deepEqual(pack(),original);
 eye.x=200;
 assert.equal(pack(),null);
 root.position.y=3;
 assert.equal(pack().count,2);
 root.children[0].geometry.attributes.position.needsUpdate=true;
 assert.equal(pack().count,2);
 assert.equal(pack(),null);
 eye.x=550;
 assert.equal(pack().count,3);
 eye.x=3000;
 assert.equal(pack().count,0);
 assert.equal(pack(),null);
});
