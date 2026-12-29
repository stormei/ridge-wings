import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,BoxGeometry,MeshStandardMaterial,Uint16BufferAttribute} from 'three';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createRigidFittings} from '../src/rendering/babylon/me-rigid.js';
import {createMeBatches} from './fixtures/master-batches.js';

test('Babylon fitting groups retain packed geometry and release moving siblings without mutating the picking hierarchy',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const root=new Group(),material=new MeshStandardMaterial();
 const parts=[.1,.3,.5].map(size=>{
  const geometry=new BoxGeometry(size,.2,.3);
  geometry.setAttribute('meDaylight',new Uint16BufferAttribute(new Uint16Array(geometry.attributes.position.count*2).fill(23456),2,true));
  const part=new Mesh(geometry,material);
  part.layers.set(1);
  part.castShadow=part.receiveShadow=true;
  root.add(part);
  return part;
 });
 root.rotation.z=.32;
 root.updateMatrixWorld(true);
 const native=createRigidFittings(scene,root);
 const legacy=createMeBatches(root);
 native.begin();
 assert.equal(native.size,1);
 const entry=native.groups.get(parts[0]);
 assert.ok(entry.joined);
 assert.equal(entry.draw.matrixWorld,parts[0].matrixWorld);
 assert.equal(entry.draw.batchSource,parts[0]);
 legacy.draw(()=>{
  const proxy=root.children.find(part=>part.visible);
  assert.deepEqual(entry.indices,proxy.geometry.index.array);
  for(const [name,field] of Object.entries(entry.fields)){
   assert.deepEqual(field.array,proxy.geometry.attributes[name].array);
   assert.equal(field.normalized,proxy.geometry.attributes[name].normalized);
  }
  assert.equal(entry.draw.geometry.boundingSphere.radius,proxy.geometry.boundingSphere.radius);
 });
 legacy.dispose();
 for(const [target,field,value] of [[parts[1].rotation,'x',.25],[parts[2],'visible',false],
  [parts[1].layers,'mask',1],[parts[0],'receiveShadow',false],[parts[1],'castShadow',false]]){
  const old=target[field];
  target[field]=value;
  native.begin();
  assert.equal(entry.joined,false);
  target[field]=old;
  native.begin();
  assert.equal(entry.joined,true);
  assert.deepEqual(root.children,parts);
 }
 parts[0].geometry.attributes.position.needsUpdate=true;
 native.begin();
 assert.equal(entry.joined,false);
 native.dispose();
 assert.ok(entry.mesh.isDisposed());
 assert.equal(native.groups.size,0);
 for(const part of parts)part.geometry.dispose();
 material.dispose();
});
