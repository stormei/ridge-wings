import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Materials/standardMaterial.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as sample from './fixtures/render-source.mjs';
import {createColourList,createDepthList} from '../src/rendering/babylon/as33-depth.js';
import {trackMePass} from '../src/rendering/babylon/me-resources.js';
import {createMeSubmission} from '../src/rendering/babylon/me-submission.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';

function fixture(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 const root=sample.branch(),source=sample.surface(),objects=new Map();
 root.position.set(21200,961,-11900);sample.xyz(root,0,0,.6);
 for(let i=0;i<5;i++){
  const g=sample.box(),part=sample.part(g,source),mesh=new Mesh('part',scene);
  part.position.set(i,i*.1,.45);sample.xyz(part,0,i*.37,0);
  root.attach(part);
  mesh.material=scene.defaultMaterial;
  for(const key of ['position','normal','uv'])mesh.setVerticesData(key,g.attributes[key].array,false,g.attributes[key].itemSize);
  mesh.setVerticesData('meDaylight',new Float32Array(24*4).fill(i),false,4);
  mesh.setIndices(g.index.array);
  objects.set(mesh,part);
 }
 root.updateMatrixWorld(true);
 return {scene,objects,source,parts:[...objects.keys()],aircraft:{root,origin:root.position,optimized:true}};
}

test('M80 rebases opaque rigid fittings without changing normals, light attributes or indexed coverage',t=>{
 const {scene,objects,parts,aircraft}=fixture(t);
 const colour=createColourList(scene,objects,aircraft),depth=createDepthList(scene,objects,null,aircraft);
 const draws=colour.collect(parts);
 assert.equal(draws.length,1);
 const [batch]=draws;
 assert.equal(batch.subMeshes[0].indexCount,180);
 const buffer=batch.getVertexBuffer('position').getBuffer();
 for(const kind of batch.getVerticesDataKinds())assert.equal(batch.getVertexBuffer(kind).getBuffer(),buffer);
 for(const [i,part] of [...objects.values()].entries()){
  part.updateMatrix();
  for(let j=0;j<24;j++){
   for(const kind of ['position','normal']){
    const v=Vector3.FromArray(part.geometry.attributes[kind].array,j*3);
    if(kind==='position')Vector3.TransformCoordinatesToRef(v,part.local,v);
    else Vector3.TransformNormalToRef(v,part.local,v).normalize();
    const actual=new Vector3().fromArray(batch.getVerticesData(kind),3*(i*24+j));
    assert.ok(Vector3.Distance(v,actual)<1e-6);
   }
   assert.equal(batch.getVerticesData('meDaylight')[(i*24+j)*4],i);
  }
 }
 const [shadow]=depth.collect(parts);
 assert.notEqual(shadow,batch);
 const moving=objects.get(parts[2]);
 sample.xyz(moving,.4,0,0);
 sample.xyz(aircraft.root,0,0,1);
 aircraft.root.updateMatrixWorld(true);
 assert.deepEqual(colour.collect(parts),[batch,parts[2]]);
 assert.equal(batch.subMeshes[0].indexCount,144);
 assert.equal(shadow.subMeshes[0].indexCount,180);
 parts[0].dispose();
 colour.collect(parts.slice(1));
 assert.equal(batch.subMeshes[0].indexCount,108);
 colour.dispose();depth.dispose();
 assert.ok(batch.isDisposed()&&shadow.isDisposed());
});

test('M80 keeps local finish, panel atlas, mirrored and scaled parts on individual transforms',t=>{
 const {scene,objects,source,parts,aircraft}=fixture(t);
 const colour=createColourList(scene,objects,aircraft);
 source.userData.meFinish={kind:'flutes'};
 assert.deepEqual(colour.collect(parts),parts);
 colour.dispose();
 const atlas=createColourList(scene,objects,aircraft);
 delete source.userData.meFinish;
 source.userData.meVisibility={};
 assert.deepEqual(atlas.collect(parts),parts);
 atlas.dispose();
 delete source.userData.meVisibility;
 objects.get(parts[0]).scale.x=-1;
 objects.get(parts[1]).scale.y=.99;
 aircraft.root.updateMatrixWorld(true);
 const mixed=createColourList(scene,objects,aircraft);
 const draws=mixed.collect(parts);
 assert.equal(draws.length,3);
 assert.deepEqual(draws.slice(1),parts.slice(0,2));
 mixed.dispose();
});

test('M80 clears both shadow and eye material maps when a mesh retires',t=>{
 const {scene,parts}=fixture(t);
 const depth=new Material('eye',scene),shadow=new Material('sun',scene);
 for(const mesh of parts){
  for(const [renderPassId,material] of [[3,shadow],[4,shadow],[7,depth]]){
   mesh.setMaterialForRenderPass(renderPassId,material);
   trackMePass(mesh,{renderPassId});
   assert.equal(material.meshMap[mesh.uniqueId],mesh);
  }
  mesh.dispose();
  assert.ok(!Object.hasOwn(shadow.meshMap,mesh.uniqueId));
  assert.ok(!Object.hasOwn(depth.meshMap,mesh.uniqueId));
 }
});

test('M80 skips static material writes but tracks UVs, uploads, lamp colours and image replacement',t=>{
 const {scene,source}=fixture(t);
 const library=createMaterialLibrary(scene);
 const s=createMeSubmission(scene,library,null,new WeakMap(),new Map(),true);
 const part=sample.part(sample.box(),source),m=s.materialFor(source,part);
 const map=source.map={image:{width:2,height:4},version:1,offset:{x:0,y:0},repeat:{x:1,y:1},center:{x:0,y:0}};
 s.surfaces.get(source).map=map;
 let calls=0;
 const texture={getInternalTexture:()=>true};
 library.texture=()=>{calls++;return texture;};
 m.albedoTexture=texture;
 const bind=()=>{s.begin();s.materialFor(source,part);};
 bind();bind();
 assert.equal(calls,1);
 map.offset.x=.4;bind();
 map.version++;bind();
 map.image={width:2,height:4};bind();
 source.emissive.set(.2,.4,.8);bind();
 assert.equal(calls,4);
 assert.equal(m.emissiveColor.b,.8);
 assert.ok(s.stats.colourReuses>0);
 m.albedoTexture=null;
 s.dispose();library.dispose();
});
