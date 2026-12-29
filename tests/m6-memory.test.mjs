import {Vector3 as SourceVector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import * as sample from './fixtures/render-source.mjs';
import {createSceneryShadows} from '../src/rendering/babylon/scenery-shadows.js';
import {meshRetainers} from '../scripts/regional-heap.mjs';

test('shadow rebuild retires the proxy from both material maps',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createDepthStencilTexture=()=>({dispose(){}});
 const shadows=createSceneryShadows(scene,{dataset:{}});
 const {near,far}=scene.sceneryShadows;
 const root=sample.branch(),group=sample.branch(),camera=new PilotCamera();
 const building=sample.part(sample.box(2,2,2),sample.surface());
 building.castShadow=true;
 group.attach(building);
 root.attach(group);
 const sun=new SourceVector3(0,-1,0);
 let previous;
 for(let i=1;i<=128;i++){
  group.userData.sceneryShadowRevision=i;
  shadows.update(root,camera,sun);
  const current=near.target.renderList[0];
  assert.ok(current&&!current.isDisposed());
  assert.equal(far.target.renderList[0],current);
  if(previous)assert.ok(previous.isDisposed());
  for(const {target,material} of [far,near]){
   assert.equal(current.getMaterialForRenderPass(target.renderPassId),material);
   assert.equal(material.meshMap[current.uniqueId],current);
   assert.equal(Object.keys(material.meshMap).length,1);
  }
  previous=current;
 }
 camera.position.x=1200;
 shadows.update(root,camera,sun);
 assert.ok(previous.isDisposed());
 for(const {target,material} of [near,far]){
  assert.equal(target.renderList.length,0);
  assert.equal(Object.keys(material.meshMap).length,0);
 }
 shadows.dispose();
});

test('root diagnosis groups numeric slots and excludes weak and ephemeron shortcuts',()=>{
 const meta={node_fields:['type','name','edge_count'],node_types:[['synthetic','object','string']],
  edge_fields:['type','name_or_index','to_node'],edge_types:[['property','weak','internal','element']]};
 const strings=['root','Mesh','map','holder','_internalMeshDataInfo','name','Scenery structures',
  'weakReference','value part of key','320','321'];
 const nodes=[0,0,3, 1,2,2, 1,1,2, 1,1,2, 2,6,0];
 const edges=[1,7,6, 2,8,9, 0,3,3, 0,9,6, 0,10,9,
  0,4,0, 0,5,12, 0,4,0, 0,5,12];
 assert.deepEqual(meshRetainers({snapshot:{meta},nodes,edges,strings}),[['holder.[].Mesh Scenery structures',2]]);
});
