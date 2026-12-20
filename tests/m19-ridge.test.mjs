import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createRidgeLight,projectRidges,terrainShelter} from '../src/rendering/babylon/ridge-light.js';

function grid(sample){
 const segments=80,n=segments+1;
 return {name:'outer',segments,bounds:{minX:-4000,maxX:4000,minZ:-2000,maxZ:2000},
  baseHeights:Float32Array.from({length:n*n},(_,i)=>sample(i%n-40,Math.floor(i/n)-40))};
}
const atlas=()=>new Uint8Array(512*1024*4);
const at=(x,z,row=512)=>4*(512*(row+40+z)+40+x);

test('opposed skyline samples leave a tilted plane clear, but shelter a flat valley floor',()=>{
 const a=atlas(),b=atlas();
 const ramp=grid((x,z)=>10*x-7*z+55);
 terrainShelter(ramp,a,512,0,true);
 assert.equal(a[at(0,0)+3],0);
 for(const axis of [0,1]){
  const valley=grid((x,z)=>Math.max(0,Math.abs([x,z][axis])-8)*[90,45][axis]);
  terrainShelter(valley,a,512);
  terrainShelter(valley,b,512,0,true);
  assert.equal(a[at(0,0)+3],0);
  assert.ok(b[at(0,0)+3]>25);
  assert.equal(b[at(0,0)+2],a[at(0,0)+2]);
  assert.equal(b[at(-25,-26)+3],a[at(-25,-26)+3]);
 }
});

test('local solar disc width grows with horizontal travel and restarts at a taller ridge',()=>{
 const lod=grid(x=>x===30?1200:x===0?1500:0);
 const original=lod.baseHeights.slice(),a=atlas(),b=atlas();
 const sun={x:1,y:.25,z:0};
 for(const row of [0,512]){
  for(const target of [a,b])terrainShelter(lod,target,row);
  projectRidges(lod,sun,a,row);
  projectRidges(lod,sun,b,row,0,true);
 }
 for(const x of [29,15,1,-1,-12]){
  const i=at(x,0);
  const width=(x>0?30-x:-x)*100*.00465*(1+.25**2);
  assert.ok(Math.abs(b[i+2]/4-width)<=.125);
  assert.deepEqual(b.slice(i,i+2),a.slice(i,i+2));
  assert.equal(b[i+3],a[i+3]);
 }
 assert.deepEqual(b.subarray(0,512*512*4),a.subarray(0,512*512*4),'far lake skyline data retained');
 assert.deepEqual(lod.baseHeights,original);
});

test('the comparison switch restores M18 uniforms and releases the only ridge texture',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const previous=globalThis.location;
 try{
  for(const enabled of [false,true]){
   globalThis.location={search:enabled?'':'?scenery19=0'};
   const ridge=createRidgeLight(scene),values={};
   ridge.setTerrain(grid(()=>0));
   ridge.update({x:0,y:.2,z:-1});
   ridge.bind({setTexture(){},setVector4(k,v){values[k]=v;}});
   assert.deepEqual(values.ridgeSteps.asArray(),[0,80,enabled?.93:.88,+enabled]);
   assert.equal(scene.textures.length,1);
   ridge.dispose();
   assert.equal(scene.textures.length,0);
  }
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
  scene.dispose();engine.dispose();
 }
});
