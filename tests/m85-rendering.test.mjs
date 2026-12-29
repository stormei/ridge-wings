import {createForestBuffers} from '../src/rendering/babylon/forest.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {GroundMap} from '../src/scenery/airfield/ground.js';
import * as sample from './fixtures/render-source.mjs';
import {createForestGroup,createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {createArrivalPreparation} from '../src/rendering/babylon/arrival-preparation.js';

test('late runway maps upload on separate frames before the dependent mesh',()=>{
 const root=sample.branch(),scene=sample.branch(),map=new GroundMap(null,0,0),normalMap=new GroundMap(null,0,0);
 scene.attach(root);
 const runway=sample.part(sample.box(),sample.surface({map,normalMap}));
 const other=sample.part(sample.box(),sample.surface());
 const calls=[];
 const queue=createArrivalPreparation(root,{
  materials:{texture:t=>calls.push(t)},
  prepareArrivalMesh:o=>{calls.push(o);}
 });
 root.attach(runway);root.attach(other);
 queue.enqueue(root);
 for(let i=0;i<4;i++)queue.step();
 assert.deepEqual(calls,[other]);
 map.image=normalMap.image={width:16,height:16};
 queue.step();assert.equal(calls.length,2);
 queue.step();assert.deepEqual(new Set(calls),new Set([other,map,normalMap]));
 queue.step();assert.equal(calls.at(-1),runway);
 queue.dispose();
});

test('forest banks share immutable template buffers until last release and keep placements independent',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),sync=createForestBuffers(scene);
 t.after(()=>engine.dispose());
 const root=createForestGroup();
 const pool=createForestBatches(root,Array.from({length:5},()=>({userData:{}})));
 t.after(()=>pool.dispose());
 const row=new Float32Array([1,2,3,14,4,.5,1,.75,.25,.125,1,.5]);
 for(const bank of [pool.a,pool.b,pool.turn]){
  bank.begin();bank.add(1,row,0);bank.display(true,{batches:0,treeTriangles:0});row[0]++;
 }
 const [a,b,c]=root.children.map(o=>{
  const mesh=new Mesh('forest',scene);
  assert.ok(sync(mesh,o));return mesh;
 });
 const buffer=(m,k)=>m.getVertexBuffer(k).getBuffer();
 for(const k of ['position','normal','uv','part'])assert.equal(buffer(a,k),buffer(b,k));
 assert.notEqual(buffer(a,'world0'),buffer(b,'world0'));
 const initial=buffer(a,'position');
 a.dispose();
 assert.equal(buffer(b,'position'),initial);
 assert.equal(b.thinInstanceGetWorldMatrices()[0].asArray()[0],2);
 const attr=root.children[1].geometry.attributes.position;
 attr.needsUpdate=true;
 sync(b,root.children[1]);
 assert.notEqual(buffer(b,'position'),initial);
 assert.equal(buffer(c,'position'),initial);
 sync(c,root.children[2]);
 assert.equal(buffer(c,'position'),buffer(b,'position'));
 const previous=buffer(c,'position');
 c.dispose();b.dispose();
 const next=new Mesh('new',scene);
 sync(next,root.children[0]);
 assert.notEqual(buffer(next,'position'),previous);
});

import {bankLayout,fieldBanks} from '../src/scenery/bjorli/m79-banks.js';

test('incremental drainage banks retain each vertex, normal, colour and index on sloping ground',()=>{
 const rows=bankLayout();
 let next,slices=0;
 do{next=rows.next();slices++;}while(!next.done);
 assert.ok(slices>50);
 const ground=(x,z)=>.015*x+.004*z+((x-z)/100)**2;
 const staged=fieldBanks(ground,next.value),direct=fieldBanks(ground);
 for(const [a,b] of [[staged,direct],[staged.children[0],direct.children[0]]]){
  for(const k in b.geometry.attributes)assert.deepEqual(a.geometry.attributes[k].array,b.geometry.attributes[k].array);
  assert.deepEqual(a.geometry.index.array,b.geometry.index.array);
  assert.deepEqual(a.geometry.userData.apronLift,b.geometry.userData.apronLift);
 }
});

import {nearAtlasCentre} from '../src/scenery/terrain/imagery-availability.js';

test('near imagery leads motion in local east/south metres with a bounded shift',()=>{
 assert.deepEqual(nearAtlasCentre(5,10,0,0),{x:5,z:10});
 assert.deepEqual(nearAtlasCentre(5,10,10,-10),{x:20,z:-5});
 assert.deepEqual(nearAtlasCentre(5,10,120,160),{x:32,z:46});
 assert.deepEqual(nearAtlasCentre(5,10,NaN,0),{x:5,z:10});
});
