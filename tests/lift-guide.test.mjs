import test from 'node:test';import assert from 'node:assert/strict';
import {visibleLiftSources,createLiftGuide} from '../src/flight/lift-guide.js';
test('guide excludes dormant, distant and invalid thermals and caps visible count',()=>{const p={x:0,y:500,z:0},sources=Array.from({length:8},(_,i)=>({x:i*100,z:0}));const s=visibleLiftSources([...sources,{x:4000,z:0},{x:NaN,z:0}],p,p=>p.x===0?0:2);assert.equal(s.length,4);assert.equal(s[0].x,100);assert.equal(visibleLiftSources(sources,p,()=>0).length,0);});
test('guide draws terrain-hugging rings, toggles off and releases scene objects',()=>{const scene={},guide=createLiftGuide(scene);const args={time:0,enabled:true,p:{x:0,y:500,z:0},getSources:()=>[{x:100,z:0,sourceX:90,sourceZ:0,radius:80}],lift:()=>2,height:()=>20};guide.update(args);const root=scene.airfieldParts[0];assert.equal(root.visible,true);assert.equal(root.children[0].geometry.activeIndices,384);assert.equal(root.children[0].geometry.attributes.position.array[1],27);guide.update({...args,enabled:false});assert.equal(root.visible,false);guide.dispose();assert.equal(scene.airfieldParts.length,0);});

import {Scene} from '@babylonjs/core/scene.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';

test('Babylon draws only the live ring and point range when the visible source count changes',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 const owner={matrixWorld:{elements:Matrix.IdentityReadOnly.m}},guide=createLiftGuide(owner);
 t.after(()=>{guide.dispose();layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const [rings,points]=owner.airfieldParts[0].children;
 for(const count of [2,1,3,0]){
  guide.update({time:count,enabled:true,p:{x:0,y:800,z:0},lift:()=>1,height:()=>20,
   getSources:()=>Array.from({length:count},(_,i)=>({x:100+i*200,z:0}))});
  layer.begin();
  layer.submit(owner,{layers:{mask:1}});
  for(const [part,vertices,mode] of [[rings,384,Material.TriangleFillMode],[points,24,Material.PointListDrawMode]]){
   const {mesh}=layer.entries.get(part);
   assert.equal(mesh.isVisible,count>0);
   if(count)assert.equal(mesh.subMeshes[0].indexCount,vertices*count);
   assert.equal(mesh.material.fillMode,mode);
  }
 }
 guide.dispose();
 assert.equal(layer.entries.size,0);
});
