import test from 'node:test';
import assert from 'node:assert/strict';
import '@babylonjs/core/Materials/standardMaterial.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {bindDepthResources,compactDepthPositions} from '../src/rendering/babylon/me-depth-resources.js';
import {bindMaterialSlots} from '../src/rendering/babylon/materials.js';
import {createDepthList} from '../src/rendering/babylon/as33-depth.js';
import * as sample from './fixtures/render-source.mjs';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 return scene;
}
const buffer=mesh=>mesh.getVertexBuffer('position').getBuffer();

test('depth positions share exact bytes within a scene and release after the last view',t=>{
 const scene=fixture(t),other=new Scene(scene.getEngine());
 const data=new Float32Array([0,0,0,1,0,0,0,1,0]);
 function draw(owner,side,override,positions=data){
  const mesh=new Mesh('test',owner);
  bindDepthResources(mesh,positions.slice(),side,override);
  return mesh;
 }
 const front=draw(scene,0),panel=draw(scene,0),back=draw(scene,1);
 const eyeMaterial=new Material('eye',scene),eye=draw(scene,0,eyeMaterial);
 const different=data.slice();different[8]=.001;
 const shifted=draw(scene,0,null,different),foreign=draw(other,0);
 const shared=buffer(front),shadow=front.material;
 assert.equal(shared,buffer(panel));
 assert.equal(shared,buffer(back));
 assert.equal(shared,buffer(eye));
 assert.notEqual(shared,buffer(shifted));
 assert.notEqual(shared,buffer(foreign));
 assert.equal(panel.material,shadow);
 assert.notEqual(back.material,shadow);
 assert.notEqual(foreign.material,shadow);
 assert.notEqual(back.material.cullBackFaces,shadow.cullBackFaces);
 front.dispose();shifted.dispose();
 assert.ok(scene.materials.includes(shadow));
 assert.deepEqual(panel.getVerticesData('position'),data);
 panel.dispose();
 assert.ok(!scene.materials.includes(shadow));
 back.dispose();
 assert.equal(shared.references,1);
 eye.dispose();
 assert.equal(shared.references,0);
 assert.ok(scene.materials.includes(eyeMaterial));
 const fresh=draw(scene,0);
 assert.notEqual(buffer(fresh),shared);
 assert.notEqual(fresh.material,shadow);
});

test('shortened and restored depth selections only upload overwritten indices',t=>{
 const scene=fixture(t),objects=new Map();
 for(let i=0;i<8;i++){
  const mesh=new Mesh('part',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,sample.part(sample.box(),sample.surface()));
 }
 const parts=[...objects.keys()],a=createDepthList(scene,objects),b=createDepthList(scene,objects);
 const [one]=a.collect(parts),[two]=b.collect(parts);
 assert.equal(buffer(one),buffer(two));
 assert.notEqual(one.geometry.getIndexBuffer(),two.geometry.getIndexBuffer());
 const full=one.getIndices().slice(),gpu=full.slice();
 let uploads=0;
 const original=scene.getEngine;
 const probe={isWebGPU:true,updateDynamicIndexBuffer(target,data,offset){
  assert.equal(target,one.geometry.getIndexBuffer());
  gpu.set(data,offset/data.BYTES_PER_ELEMENT);uploads++;
 }};
 try{
  scene.getEngine=()=>probe;
  for(const ids of [[0,1,2,3],[],[0,1,2,3,4,5,6,7],[0,1,4,5],[0,1,2,3,4,5,6,7]]){
   const result=a.collect(ids.map(i=>parts[i]));
   if(!ids.length){assert.equal(result.length,0);continue;}
   assert.equal(result[0].subMeshes[0].indexCount,ids.length*36);
   assert.deepEqual([...gpu.slice(0,ids.length*36)],ids.flatMap(i=>[...full.slice(i*36,i*36+36)]));
   assert.deepEqual(two.getIndices(),full);
  }
 }finally{scene.getEngine=original;}
 assert.equal(uploads,2);
 a.dispose();
 assert.equal(b.collect(parts)[0],two);
 b.dispose();
});

test('material slots resolve repeats once and refresh overrides, order and ownership',t=>{
 const scene=fixture(t),a={},b={},entry={},object={name:'group',material:[a,b,a,a]};
 const bindings=new Map([[a,new Material('a',scene)],[b,new Material('b',scene)]]);
 let calls=0;
 const bind=()=>bindMaterialSlots(scene,entry,object,source=>{calls++;return bindings.get(source);});
 const multi=bind(),layout=entry.layout;
 assert.equal(calls,2);
 const override=new Material('override',scene);
 bindings.set(a,override);
 assert.equal(bind(),multi);
 assert.equal(layout,entry.layout);
 assert.equal(calls,4);
 assert.deepEqual([...multi.subMaterials],[override,bindings.get(b),override,override]);
 object.material[0]=b;
 bind();
 assert.deepEqual([...multi.subMaterials],[bindings.get(b),bindings.get(b),override,override]);
 object.material.length=1;
 bind();
 assert.equal(multi.subMaterials.length,1);
 object.material=a;
 assert.equal(bind(),override);
 assert.ok(!scene.multiMaterials.includes(multi));
 assert.ok(scene.materials.includes(override));
});

test('depth compaction preserves every indexed float bit, winding and the 32-bit range',()=>{
 const n=70000,positions=new Float32Array(n*3);
 for(let i=0;i<n;i++)positions.set([i%66000,(i%11)*.00001,-1],3*i);
 positions[3]=-0;positions[4]=0;
 const indices=Uint32Array.from({length:n*3},(_,i)=>(i*7919)%n);
 const before=indices.slice(),original=new Uint32Array(positions.buffer.slice(0));
 const packed=compactDepthPositions(positions,indices),words=new Uint32Array(packed.buffer);
 assert.equal(packed.length,3*66001);
 assert.equal(indices[before.indexOf(1)],1);
 for(let i=0;i<indices.length;i++){
  for(let j=0;j<3;j++)assert.equal(words[3*indices[i]+j],original[3*before[i]+j]);
 }
});

test('optimized depth packing narrows indices after merging repeated positions across large meshes',t=>{
 const scene=fixture(t),objects=new Map(),pass=createDepthList(scene,objects,null,
  {root:sample.branch(),origin:{x:0,y:0,z:0},optimized:true});
 const g=sample.box(),surface=sample.surface();
 const xyz=g.attributes.position.array;
 const vertices=new Float32Array(1500*xyz.length);
 for(let i=0;i<1500;i++)vertices.set(xyz,i*xyz.length);
 g.attributes.position=new sample.FlightStream(vertices,3);
 for(let i=0;i<2;i++){
  const mesh=new Mesh('surface',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,sample.part(g,surface));
 }
 const [draw]=pass.collect([...objects.keys()]);
 assert.equal(draw.getTotalVertices(),8);
 assert.ok(draw.getIndices() instanceof Uint16Array);
 const packed=draw.getVerticesData('position');
 draw.getIndices().forEach((index,i)=>{
  const v=g.index.array[i%g.index.count];
  assert.deepEqual(packed.slice(3*index,3*index+3),xyz.slice(3*v,3*v+3));
 });
 pass.dispose();
});
