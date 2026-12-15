import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createApronWearPixels} from '../src/scenery/bjorli/bjorli-apron-wear.js';

test('photo refinements reduce scenery material submissions within a small triangle budget',async()=>{
 let primitives=0,triangles=0;
 for(const asset of ['hangar','clubhouse','community']){
  const bytes=await fs.readFile(new URL(`../public/models/bjorli/${asset}.glb`,import.meta.url));
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  assert.equal(json.meshes.length,1,'equipment is consolidated into one mesh');
  for(const mesh of json.meshes)for(const p of mesh.primitives){primitives++;triangles+=json.accessors[p.indices].count/3;}
 }
 assert.ok(primitives<=32,`material submissions ${primitives}; prior pass used 78`);
 assert.ok(triangles<=33000,`scenery triangles ${triangles}`);
});
test('apron wear stays deterministic, opaque and within a single small texture',()=>{
 const a=createApronWearPixels(64),b=createApronWearPixels(64);
 assert.deepEqual(a,b);assert.equal(a.length,64*64*4);
 const tones=[];
 for(let i=0;i<a.length;i+=4){assert.equal(a[i+3],255);tones.push(a[i]);}
 assert.ok(Math.max(...tones)-Math.min(...tones)>40,'repair patterns retain tonal detail');
 assert.ok(tones.reduce((a,b)=>a+b,0)/tones.length>150,'weathering must preserve light-grey pavement');
});
