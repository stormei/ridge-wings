import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {TowRope} from '../src/flight/aerotow-physics.js';
import {createTowline} from '../src/flight/towline.js';
import {applyInstrumentTransform,interpolate} from '../src/aircraft/powered/instrument-transform.js';

test('flight towline follows every hook and rope node in a single reusable line strip',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  const rope=new TowRope(),a=new Vector3(2,60,2),b=new Vector3(2,60,62);
  const line=createTowline({scene,materials:{processing:scene.imageProcessingConfiguration}},rope);
  const mesh=scene.getMeshByName('Eurofox towline'),material=mesh.material;
  assert.equal(mesh.isEnabled(),false);
  assert.equal(material.fillMode,Material.LineStripDrawMode);
  assert.equal(material.unlit,true);
  assert.equal(mesh.getTotalIndices(),rope.config.segments+1);
  rope.reset(a,b);line.draw();
  const buffer=mesh.getVertexBuffer('position');
  assert(mesh.isEnabled());
  rope.release();
  for(let i=0;i<120;i++)rope.step(1/120,a,b);
  line.draw();
  assert.equal(mesh.getVertexBuffer('position'),buffer);
  assert.deepEqual(mesh.getVerticesData('position'),Float32Array.from(rope.nodes.flatMap(node=>node.p.asArray())));
  assert(mesh.getBoundingInfo().boundingBox.minimum.y<59);
  line.hide();assert.equal(mesh.isEnabled(),false);
  line.dispose();assert(mesh.isDisposed());assert(!scene.materials.includes(material));
 }finally{engine.dispose();}
});

test('powered instrument animation preserves neutral position and reads degrees for rotation',()=>{
 const neutral=new Vector3(.2,.1,.5),axis=new Vector3(0,0,1);
 let position,rotation;
 const pivot={position:{copyFrom:v=>position=v.clone()},quaternion:{copyFrom:q=>rotation=q.clone()}};
 applyInstrumentTransform({pivot,neutral,axis,translate:true},.25);
 assert.equal(position.z,.75);assert.equal(neutral.z,.5);
 applyInstrumentTransform({pivot,neutral,axis},interpolate([[0,-180],[100,180]],75));
 const v=new Vector3(1,0,0).applyRotationQuaternionInPlace(rotation);
 assert(Vector3.Distance(v,new Vector3(0,1,0))<1e-12);
});
