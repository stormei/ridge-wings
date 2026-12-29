import {Vector3 as SourceVector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {Matrix as PoseMatrix} from '@babylonjs/core/Maths/math.vector.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as sample from './fixtures/render-source.mjs';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {
 createSceneryShadows,sceneryProjection,packSceneryCasters,packShadowTrees
} from '../src/rendering/babylon/scenery-shadows.js';

test('stationary light texels stay fixed through head motion and depth grows towards the sun',()=>{
 for(const radius of [176,704]){
  for(const light of [new SourceVector3(0,-.8,-.6),new SourceVector3(0,-1,0)]){
   const eye=new SourceVector3();
   const projection=sceneryProjection(eye,light,radius);
   const caster=new Vector3(38,15,17);
   const near=Vector3.TransformCoordinates(caster,projection);
   const ground=Vector3.TransformCoordinates(caster.add(new Vector3(light.x,light.y,light.z).scale(15/-light.y)),projection);
   assert.ok(near.z>ground.z);
   assert.ok(Math.abs(near.x-ground.x)<1e-6&&Math.abs(near.y-ground.y)<1e-6);
   const moved=Vector3.TransformCoordinates(caster,sceneryProjection(eye.set(.05,.05,.05),light,radius));
   assert.equal(moved.x,near.x);
   assert.equal(moved.y,near.y);
  }
 }
});

function groupFixture(){
 const root=sample.branch(),group=sample.branch();
 root.attach(group);
 group.position.set(32,6,4);
 group.userData.sceneryShadowRevision=1;
 const mesh=sample.part(sample.box(2,2,2),sample.surface());
 mesh.castShadow=true;
 group.attach(mesh);
 root.updateMatrixWorld();
 return {root,group,mesh};
}

test('world-space casters include the transformed parked and mapped geometry, skipping glass, distant and replaced structures',()=>{
 const {root,group,mesh}=groupFixture();
 const glass=sample.part(mesh.geometry,mesh.material);
 glass.material=sample.surface({transparent:true});group.attach(glass);
 const instances=sample.part(sample.expanded(mesh.geometry),mesh.material);
 instances.isInstancedMesh=true;instances.count=3;
 instances.instanceMatrix=new sample.FlightStream(new Float32Array(48),16);
 instances.castShadow=true;
 PoseMatrix.Scaling(0,0,0).copyToArray(instances.instanceMatrix.array);
 PoseMatrix.Translation(0,0,1200).copyToArray(instances.instanceMatrix.array,16);
 PoseMatrix.Translation(0,0,10).copyToArray(instances.instanceMatrix.array,32);
 group.attach(instances);
 root.updateMatrixWorld();
 const packed=packSceneryCasters([group],new SourceVector3());
 assert.equal(packed.count,2);
 assert.equal(packed.indices.length,72);
 const scan=new sample.FlightGeometry({position:new sample.FlightStream(packed.positions,3)});
 scan.computeBoundingBox();
 assert.deepEqual(scan.boundingBox.min.asArray(),[31,5,3]);
 assert.deepEqual(scan.boundingBox.max.asArray(),[33,7,15]);
 assert.ok(packed.indices.every(i=>i<packed.positions.length/3));
});

test('regional buildings share colour buffers across cascades and release just the retired tile',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createDepthStencilTexture=()=>({dispose(){}});
 const library=createGeometryLibrary(scene),canvas={dataset:{}};
 const shadows=createSceneryShadows(scene,canvas,library);
 const {root,group,mesh}=groupFixture();
 group.position.set(0,0,0);
 mesh.name='REGIONAL_BUILDINGS';
 root.updateMatrixWorld();
 const colour=new Mesh('eye',scene);
 assert.ok(library.sync(colour,mesh));
 const camera=new PilotCamera(),direction=new Vector3(0,-.8,-.6);
 const update=()=>shadows.update(root,camera,direction);
 update();
 const {near,far}=scene.sceneryShadows;
 const caster=near.target.renderList[0],buffer=colour.geometry;
 assert.notEqual(caster,colour);
 assert.ok(caster.geometry===buffer);
 assert.equal(caster.layerMask&scene.defaultRenderableLayerMask,0);
 assert.ok(far.target.renderList[0]===caster);
 const other=sample.part(mesh.geometry,mesh.material);other.castShadow=true;other.name=mesh.name;
 other.geometry=mesh.geometry.clone();
 group.attach(other);
 group.userData.sceneryShadowRevision++;
 update();
 assert.ok(near.target.renderList[0]===caster);
 const retired=far.target.renderList[1];
 assert.equal(canvas.dataset.sceneryCasters,'2');
 group.remove(other);
 group.userData.sceneryShadowRevision++;
 update();
 assert.ok(retired.isDisposed());
 assert.equal(far.target.renderList.length,1);
 assert.ok(near.target.renderList[0]===caster);
 // The depth shader needs baked world positions for translated sources.
 group.position.x=42;
 root.updateMatrixWorld();
 group.userData.sceneryShadowRevision++;
 update();
 assert.ok(caster.isDisposed());
 const packed=near.target.renderList[0];
 assert.notEqual(packed.geometry,buffer);
 assert.equal(Math.max(...packed.getVerticesData('position').filter((_,i)=>i%3===0)),43);
 shadows.dispose();
 assert.equal(buffer.isDisposed(),false);
 assert.equal(scene.meshes.length,1);
 colour.dispose();
 assert.ok(buffer.isDisposed());
});

test('near tree proxies follow the live stem, terrain height, density and growth',()=>{
 const array=new Float32Array(4*13);
 for(let i=0;i<4;i++)array.set([21,4,10,15,5,.1,1,1,0,0,.3,.7,0],i*13);
 array[13]=280;
 array[26+11]=1.4;
 const page={
  geometry:{attributes:{baseHeight:{data:{array,stride:13}}},instanceCount:3},
  material:{uniforms:{growth:{value:1.2},density:{value:1}}}
 };
 const packed=packShadowTrees([page],new SourceVector3());
 assert.equal(packed.count,1);
 assert.equal(packed.indices.length,24);
 assert.deepEqual([...packed.positions.slice(0,6)],[21,4,10,21,22,10]);
});

test('the cached cascades refresh independently without replacing the aircraft light',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),canvas={dataset:{}};
 t.after(()=>engine.dispose());
 // NullEngine has no native depth attachment. Check the requested PCF
 // options here and exercise the actual sampler in the Chrome smoke test.
 engine.createDepthStencilTexture=(_,options)=>{
  assert.equal(options.comparisonFunction,Constants.GREATER);
  assert.equal(options.bilinearFiltering,true);
  return {dispose(){}};
 };
 const shadows=createSceneryShadows(scene,canvas);
 const {root,group}=groupFixture(),camera=new PilotCamera();
 const direction=new Vector3(0,-.8,-.6);
 const update=()=>shadows.update(root,camera,direction);
 update();
 const {near,far}=scene.sceneryShadows;
 const oldNear=near.projection,oldFar=far.projection;
 assert.equal(scene.lights.length,0);
 assert.ok(near.target.renderList[0]===far.target.renderList[0]);
 assert.equal(near.target.renderList[0].layerMask&scene.defaultRenderableLayerMask,0);
 update();
 assert.ok(oldNear===near.projection);
 let deferred=0;
 scene.flightBudget={deferMovingShadows(){deferred++;return true;}};
 camera.position.x+=19;update();
 assert.equal(deferred,1);
 assert.ok(oldNear===near.projection);
 camera.position.x+=6;update();
 assert.equal(deferred,1);
 assert.notEqual(oldNear,near.projection);
 assert.ok(oldFar===far.projection);
 const prev=near.target.renderList[0];
 group.userData.sceneryShadowRevision++;update();
 assert.notEqual(prev,near.target.renderList[0]);
 assert.notEqual(oldFar,far.projection);
 assert.equal(canvas.dataset.sceneryCasters,'1');
 direction.y=1;update();
 assert.equal(scene.sceneryShadows.power,0);
 assert.equal(canvas.dataset.sceneryShadows,'idle');
 shadows.dispose();
 assert.equal(scene.customRenderTargets.length,0);
 assert.equal(scene.meshes.length,0);
 assert.equal(scene.materials.length,0);
 assert.equal(scene.textures.length,0);
});
