import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as sample from './fixtures/render-source.mjs';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createForestVisibility} from '../src/rendering/babylon/forest-visibility.js';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 scene.residentProps=true;
 const source=sample.part(sample.box(),sample.surface());
 // Exercise the legacy geometry library independently of native facility batching.
 source.residentProp=true;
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
 source.geometry.drawRange={start:0,count:3};
 draw();
 assert.equal(mesh.subMeshes[0].indexCount,3);
 source.geometry.drawRange={start:0,count:Infinity};
 draw();
 assert.equal(mesh.subMeshes[0].indexCount,36);
 source.geometry=sample.panel();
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
  const moving=sample.part(source.geometry,m);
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
