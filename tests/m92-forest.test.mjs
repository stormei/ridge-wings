import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '@babylonjs/core/Materials/standardMaterial.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createForestLayer} from '../src/rendering/babylon/forest.js';
import {createForestBatches,createForestGroup} from '../src/scenery/vegetation/forest-batches.js';
import {STRIDE} from '../src/scenery/vegetation/habitat.js';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {forestFloorGeometry} from '../src/scenery/vegetation/forest-floor.js';
import {createHash} from 'node:crypto';

test('M91 plant and floor streams match across 210 combinations',()=>{
 const baseline=createHash('sha256');
 function hash(g){
  const h=createHash('sha256');
  for(const k of ['position','normal','uv','part'])h.update(g.attributes[k].array);
  h.update(g.index.array);
  baseline.update(h.digest('hex')+'\n');
 }
 const configs=[[],[true],[false,true,true,true,true,true,true,true,true],[true,true,true,true,true,true,true,true,true]];
 for(let k=0;k<8;k++)for(let v=0;v<3;v++)for(let l=0;l<2;l++){
  for(const cfg of configs)hash(plantGeometry(k,l,v,...cfg));
 }
 for(let k=7;k<=9;k++)for(let v=0;v<3;v++){
  for(const f of [false,true])hash(forestFloorGeometry(k,v,f,f,false));
 }
 assert.equal(baseline.digest('hex'),'37fa52eb9111d0743547c6048a7a4e5d514b001e48da616f3ed03366e2329707');
});

test('flight forests and GPU instance submission stay free of Three.js',()=>{
 const files=new Set(['../src/scenery/vegetation/vegetation.js','../src/rendering/babylon/forest.js',
  '../src/rendering/babylon/forest-visibility.js'].map(f=>new URL(f,import.meta.url).href));
 for(const file of files){
  const text=readFileSync(new URL(file),'utf8');
  for(const [,id] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]([^'"]+)['"]/g)){
   assert.doesNotMatch(id,/^(?:three(?:\/|$)|@takram\/three-)/,file);
   if(id.startsWith('.')&&/\.[cm]?[jt]s$/.test(id))files.add(new URL(id,file).href);
  }
 }
});

test('regional forests follow their owner for thin instances, reflections and shadow pages',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const renderer={scene,frame:1,policy:{resident:true},materials:{get:()=>scene.defaultMaterial},
  lakeMirror:{active:true,draws:[]}};
 const layer=createForestLayer(renderer),root={},owner={parent:root,visible:false};
 const group=createForestGroup(owner),pool=createForestBatches(group,Array.from({length:5},()=>({userData:{}})));
 t.after(()=>{layer.dispose();pool.dispose();scene.dispose();engine.dispose();});
 layer.add(group);
 pool.a.begin();
 for(const lod of [2,4])pool.a.add(lod,new Float32Array(STRIDE),0);
 pool.a.display(true,{batches:0,treeTriangles:0});
 const draw=()=>layer.submit(root,{layers:{mask:1}});
 draw();
 assert.equal(scene.meshes.length,0);
 owner.visible=true;
 renderer.frame++;
 draw();
 assert.equal(scene.meshes.length,2);
 assert.ok(scene.meshes.every(mesh=>mesh.isVisible&&mesh.thinInstanceCount===1));
 assert.equal(renderer.lakeMirror.draws.length,1);
 assert.deepEqual([...layer.shadowPages(root)].map(p=>p.level),[4]);
 owner.parent=null;
 renderer.frame++;
 draw();
 assert.ok(scene.meshes.every(mesh=>!mesh.isVisible));
 assert.deepEqual([...layer.shadowPages(root)],[]);
 layer.remove(group);
 assert.equal(scene.meshes.length,0);
});

import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {viewpoint} from '../src/scenery/vegetation/forest-view.js';

test('turn padding only extends the leading side of the absolute forest view',()=>{
 const camera={position:{x:51000,y:580,z:56000},quaternion:{x:0,y:0,z:0,w:1},aspect:1,
  updateMatrixWorld(){},
  matrixWorldInverse:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,-51000,-580,-56000,1]},
  projectionMatrix:{elements:[1,0,0,0,0,1,0,0,0,0,-1.0001,-1,0,0,-2.0001,0]}};
 const motion={forward:new Vector3(0,0,-1),turn:new Vector3(.01,0,0),roll:0};
 const {planes,padded}=viewpoint(camera,motion);
 const inside=(set,x,z)=>set.every(p=>p.dotCoordinate(new Vector3(51000+x,580,56000+z))>=0);
 assert.ok(inside(planes,0,-100));
 assert.ok(!inside(planes,0,1));
 assert.ok(!inside(planes,110,-100));
 assert.ok(inside(padded,110,-100));
 assert.ok(!inside(padded,-110,-100));
 assert.ok(!inside(padded,0,-25000));
});
