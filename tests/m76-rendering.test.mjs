import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as T from 'three';
import {batchStaticProp} from '../src/scenery/bjorli/static-batches.js';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createForestVisibility} from '../src/rendering/babylon/forest-visibility.js';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 scene.residentProps=true;
 const root=new T.Group(),source=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
 root.add(source);
 batchStaticProp(root);
 assert.equal(source.residentProp,true);
 t.after(()=>engine.dispose());
 return {scene,source};
}

test('resident geometry follows edits, range changes and replacement',t=>{
 const {scene,source}=fixture(t);
 const {sync}=createGeometryLibrary(scene),mesh=new Mesh('prop',scene);
 const draw=()=>assert.equal(sync(mesh,source),true);
 draw();
 const original=mesh.geometry;
 draw();
 assert.equal(mesh.geometry,original);
 const position=source.geometry.attributes.position;
 position.setX(0,19);
 position.needsUpdate=true;
 draw();
 assert.equal(mesh.getVerticesData('position')[0],19);
 source.geometry.setDrawRange(0,3);
 draw();
 assert.equal(mesh.subMeshes[0].indexCount,3);
 source.geometry.setDrawRange(0,Infinity);
 draw();
 assert.equal(mesh.subMeshes[0].indexCount,36);
 source.geometry=new T.PlaneGeometry();
 draw();
 assert.notEqual(mesh.geometry,original);
 assert.equal(mesh.subMeshes[0].indexCount,6);
});

test('rigid GLB material changes invalidate on version and moving parts stay live',t=>{
 const {scene,source}=fixture(t);
 const library=createMaterialLibrary(scene);
 try{
  const m=source.material,lit=library.get(m,source);
  m.roughness=.23;
  m.needsUpdate=true;
  assert.equal(library.get(m,source).roughness,.23);
  const moving=new T.Mesh(source.geometry,m);
  scene.getFrameId=()=>1;
  m.roughness=.6;
  assert.equal(library.get(m,moving).roughness,.6);
  m.visible=false;
  assert.equal(library.get(m,source),null);
  m.visible=true;
  assert.equal(library.get(m),lit);
 }finally{library.dispose();}
});

test('direct forest path needs no GPU storage on unsupported engines',()=>{
 assert.equal(createForestVisibility({getCaps:()=>({supportComputeShaders:false})},{}),null);
});
