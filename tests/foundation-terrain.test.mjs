import test from 'node:test';
import assert from 'node:assert/strict';
import {nearImageryPriority} from '../src/scenery/terrain/terrain-departure.js';
import {focusSegments} from '../src/scenery/terrain/terrain-focus.js';
import {createTerrainStream} from '../src/scenery/terrain/terrain-stream.js';

test('z17 texel footprint changes refresh priority with zoom and retains it near threshold',()=>{
 const priority=(agl,previous,focalPixels=850)=>nearImageryPriority({agl,latitude:62.235,focalPixels,previous});
 assert.equal(priority(470,false),true);
 assert.equal(priority(550,true),true);
 assert.equal(priority(550,false),false);
 assert.equal(priority(650,true),false);
 assert.equal(priority(650,false,1600),true);
 assert.equal(priority(0,false),true);
 assert.equal(priority(600,true,NaN),false);
});

test('projected DEM error selects 64 or 112 segments with hysteresis on the same inset',()=>{
 const patch={count:2,bounds:{minX:0,minZ:0,maxX:1140,maxZ:1140},distance:4200};
 const bend=(x,z)=>Math.abs(z-570)*1.5*128/1140;
 const select=(height,previousSegments)=>focusSegments(patch,bend,{
  focalPixels:height/(2*Math.tan(65*Math.PI/360)),previousSegments
 });
 assert.equal(select(540),64);
 assert.equal(select(1080,112),64);
 assert.equal(select(1440,64),64);
 assert.equal(select(1440,112),112);
 assert.equal(select(2160),112);
 assert.equal(select(NaN),112);
});

test('repeated tile churn across stream restarts keeps decoded residency bounded and reports failures',async()=>{
 for(let reload=0;reload<4;reload++){
  const budget=256*256*4*8;
  const stream=createTerrainStream({decodedBudget:budget,load:async key=>{
   if(key==='missing')throw Error('missing');
   return {width:256,height:256,close(){}};
  }});
  assert.equal(stream.stats.meanLoadMs,null);
  for(let strip=0;strip<100;strip++){
   await Promise.all(Array.from({length:16},(_,i)=>stream.load(strip*16+i)));
   assert.equal(stream.stats.decodedBytes,budget);
  }
  await assert.rejects(stream.load('missing'),/missing/);
  const stats=stream.stats;
  assert.equal(stats.loaded,1600);
  assert.equal(stats.evictions,1592);
  assert.equal(stats.failed,1);
  assert.equal(stats.pending,0);
  assert.ok(stats.meanLoadMs>=0&&stats.meanLoadMs<=stats.maxLoadMs);
  stream.dispose();
  stream.dispose();
  assert.equal(stream.stats.closed,8);
  assert.equal(stream.stats.decodedBytes,0);
 }
});

test('an invalidated sibling cannot resurrect a released patch while its replacement loads',async()=>{
 const {PerspectiveCamera}=await import('three');
 const {focusPlan,createTerrainFocus}=await import('../src/scenery/terrain/terrain-focus.js');
 const camera=new PerspectiveCamera(65,1.45,1,30000);
 camera.position.y=900;
 const rings=[285,570,1425,2280,6840,13680,22800].map((r,i)=>({
  zoom:18-i,key:'grid'+i,bounds:{minX:-r,minZ:-r,maxX:r,maxZ:r},
  mesh:{visible:true,material:{userData:{}}}
 }));
 const options={rings,camera,airport:{lat:62.235,lon:8.245278},sample:x=>.2*x};
 const slots=new Map();
 let pause,loads=0,released=0;
 const focus=createTerrainFocus({...options,status(){},
  publish:(lod,i)=>lod?slots.set(i,lod):slots.delete(i),
  load:async lod=>{
   loads++;
   lod.key=[lod.zoom,lod.ix,lod.iy].join('/');
   lod.bounds=focusPlan(options).find(p=>p.key===lod.key).bounds;
   lod.mesh={removeFromParent(){released++;},geometry:{dispose(){}},material:{userData:{},map:{dispose(){}},dispose(){}}};
   if(slots.size)await new Promise(resolve=>{pause=resolve;});
  }});
 const pan=(z,t)=>{
  camera.lookAt(4200,900,z);
  camera.updateMatrixWorld();
  focus.update(t);focus.update(t+600);
 };
 const t=performance.now()+1000;
 pan(0,t);await new Promise(setImmediate);
 assert.equal(slots.size,4);
 pan(-150,t+5000);
 assert.equal(loads,5);
 // Move the inner clip edge over a previous sibling and back before decode.
 const inner=rings[3].bounds;
 const old=inner.maxX;
 inner.maxX=6800;focus.validate();inner.maxX=old;
 assert.equal(slots.size,0);
 pause();await new Promise(setImmediate);
 assert.equal(slots.size,0);
 assert.equal(released,loads);
 assert.equal(focus.stats.released,loads);
 focus.dispose();
});
