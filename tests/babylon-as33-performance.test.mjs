import "@babylonjs/core/Materials/standardMaterial.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Frustum,BoxGeometry,MeshStandardMaterial,Mesh as Part,BackSide,DoubleSide} from 'three';
import {createDepthList,createColourList,rigidDepthSide} from '../src/rendering/babylon/as33-depth.js';
import {overlapsFace} from '../src/rendering/babylon/as33-pass.js';

test('reflection faces keep seam crossings and reject distant opposite faces',()=>{
 const axes=[[1,0,0],[-1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
 for(const [face,point] of axes.entries()){
  for(let f=0;f<6;f++)assert.equal(overlapsFace(f,...point,.1),face===f);
  assert.ok(overlapsFace(face,0,0,0,.01));
 }
 assert.ok(overlapsFace(0,.87,1,0,.1));
 assert.ok(overlapsFace(3,.87,1,0,.1));
});

test('only solid rigid geometry with matching winding can share a depth draw',()=>{
 const part=new Part(new BoxGeometry(),new MeshStandardMaterial());
 assert.equal(rigidDepthSide(part),BackSide);
 part.material.shadowSide=DoubleSide;
 assert.equal(rigidDepthSide(part),DoubleSide);
 part.material.alphaTest=.5;
 assert.equal(rigidDepthSide(part),undefined);
 part.material.alphaTest=0;
 part.isSkinnedMesh=true;
 assert.equal(rigidDepthSide(part),undefined);
});

test('depth selection follows culling, changed transforms and geometry updates per pass',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map();
 for(let i=0;i<13;i++){
  const mesh=new Mesh('part',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,new Part(new BoxGeometry(),new MeshStandardMaterial()));
 }
 const meshes=[...objects.keys()],sun=createDepthList(scene,objects),panel=createDepthList(scene,objects);
 const [batch]=sun.collect(meshes);
 const [other]=panel.collect(meshes);
 assert.equal(batch.subMeshes[0].indexCount,13*36);
 assert.equal(sun.collect(meshes.slice(1)).length,1);
 assert.equal(batch.subMeshes[0].indexCount,12*36);
 assert.equal(other.subMeshes[0].indexCount,13*36);
 assert.deepEqual(sun.collect([]),[]);
 assert.equal(sun.collect(meshes).length,1);
 assert.equal(batch.subMeshes[0].indexCount,13*36);
 objects.get(meshes[3]).matrixWorld.makeTranslation(1,0,0);
 objects.get(meshes[5]).geometry.attributes.position.needsUpdate=true;
 assert.deepEqual(sun.collect(meshes).slice(1),[meshes[3],meshes[5]]);
 assert.equal(batch.subMeshes[0].indexCount,11*36);
 sun.dispose();panel.dispose();
 assert.ok(batch.isDisposed()&&other.isDisposed());
});

import {flightSize,rigidInView,qualityScenery,cacheShadowDraws} from '../src/rendering/babylon/renderer.js';

test('native cockpit pixels are independent of the scenery controller',()=>{
 for(const scale of [1,1.3,1.5]){
  const size=flightSize(1100,680,scale,true,false,2);
  assert.deepEqual(size,{width:Math.round(1100*scale),height:Math.round(680*scale),outputWidth:2200,outputHeight:1360});
 }
 assert.equal(flightSize(1100,680,1.5,false,false,2).outputWidth,1650);
 assert.equal(flightSize(1920,1080,1,true,true,2).outputWidth,1920);
 assert.equal(flightSize(1100,680,1,true,false,1).outputWidth,1100);
 assert.equal(flightSize(1100,680,1,true,false,3).outputWidth,2200);
});

test('a later cockpit view can batch newly visible shadow casters independently',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map();
 for(let i=0;i<16;i++){
  const mesh=new Mesh('part',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,new Part(new BoxGeometry(),new MeshStandardMaterial()));
 }
 const parts=[...objects.keys()],pass=createDepthList(scene,objects);
 const [first]=pass.collect(parts.slice(0,8));
 const both=pass.collect(parts);
 assert.equal(both.length,2);
 assert.equal(both[0],first);
 assert.equal(both[1].subMeshes[0].indexCount,8*36);
 assert.equal(pass.collect(parts.slice(0,8)).length,1);
 assert.equal(pass.collect(parts).length,2);
 for(const mesh of parts.slice(0,8))mesh.dispose();
 assert.equal(pass.collect(parts.slice(8)).length,1);
 assert.ok(first.isDisposed());
 pass.dispose();
});

test('opaque batches keep daylight values and release moved or repainted parts',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map(),material=new MeshStandardMaterial();
 for(let i=0;i<8;i++){
  const mesh=new Mesh('switch',scene);
  const g=new BoxGeometry();
  mesh.material=scene.defaultMaterial;
  mesh.setVerticesData('position',g.attributes.position.array,false,3);
  mesh.setVerticesData('normal',g.attributes.normal.array,false,3);
  mesh.setVerticesData('meDaylight',new Float32Array(24*4).fill(i),false,4);
  mesh.setIndices(g.index.array);
  objects.set(mesh,new Part(g,material));
 }
 const parts=[...objects.keys()],pass=createColourList(scene,objects);
 const [batch]=pass.collect(parts);
 assert.equal(batch.subMeshes[0].indexCount,8*36);
 assert.equal(batch.getVerticesData('meDaylight')[4*24*5],5);
 assert.equal(batch.material,scene.defaultMaterial);
 // The mirror and cabin probe must not overwrite the main draw range.
 const mirror=createColourList(scene,objects);
 const [subset]=mirror.collect(parts.slice(0,5));
 assert.notEqual(subset,batch);
 assert.equal(subset.subMeshes[0].indexCount,5*36);
 assert.equal(batch.subMeshes[0].indexCount,8*36);
 mirror.dispose();
 assert.ok(!batch.isDisposed());
 assert.ok(!parts[0].isDisposed());
 objects.get(parts[2]).matrixWorld.makeTranslation(0,.03,0);
 objects.get(parts[6]).geometry.attributes.normal.needsUpdate=true;
 const result=pass.collect(parts);
 assert.equal(result.length,3);
 assert.equal(result[1],parts[2]);
 assert.equal(result[2],parts[6]);
 assert.equal(batch.subMeshes[0].indexCount,6*36);
 pass.dispose();
 assert.ok(batch.isDisposed());
 assert.ok(scene.materials.includes(scene.defaultMaterial));
});

test('rigid bounds reject a long offscreen part but retain seams and wing flex',()=>{
 const part=new Part(new BoxGeometry(10,.1,.1),new MeshStandardMaterial());
 part.geometry.computeBoundingSphere();
 const view=new Frustum().setFromProjectionMatrix(part.matrixWorld);
 part.matrixWorld.makeTranslation(0,2,0);
 assert.ok(view.intersectsObject(part));
 assert.equal(rigidInView(part,view),false);
 part.matrixWorld.makeTranslation(0,1.06,0);
 assert.equal(rigidInView(part,view),true);
 part.matrixWorld.makeRotationZ(Math.PI/2).setPosition(0,2,0);
 assert.equal(rigidInView(part,view),true);
 part.matrixWorld.makeTranslation(0,2,0);
 part.material.userData.wingFlex={};
 assert.equal(rigidInView(part,view),true);
});

import {Observable} from '@babylonjs/core/Misc/observable.js';

test('shadow draw bundles are scoped to a complete render pass and restore the engine mode',()=>{
 const map={onBeforeBindObservable:new Observable(),onAfterUnbindObservable:new Observable()};
 const engine={compatibilityMode:true};
 cacheShadowDraws(engine,map);
 for(const before of [true,false,true]){
  engine.compatibilityMode=before;
  map.onBeforeBindObservable.notifyObservers(map);
  assert.equal(engine.compatibilityMode,false);
  map.onAfterUnbindObservable.notifyObservers(map);
  assert.equal(engine.compatibilityMode,before);
 }
});


test('FSR Quality caps landscape pixels while keeping native instruments and the original cloud budget',()=>{
 const retina=flightSize(1100,680,1.5,true,false,2);
 assert.deepEqual(qualityScenery(retina),{width:1467,height:907,outputWidth:2200,outputHeight:1360,
  cloudWidth:1650,cloudHeight:1020});
 for(const scale of [1,1.2,1.3]){
  const below=flightSize(1100,680,scale,true,false,2);
  assert.equal(qualityScenery(below),below);
 }
 const fixed=flightSize(1920,1080,1,true,true,2);
 assert.equal(qualityScenery(fixed),fixed);
});
