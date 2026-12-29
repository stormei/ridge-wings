import {floats,GroundMap} from '../src/scenery/airfield/ground.js';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readRasterTile} from '../src/scenery/vegetation/raster-tile.js';
import {rockSurfaceWGSL,rockSurfaceShader} from '../src/rendering/babylon/rock-surface.js';

test('M41 decodes north first and covers every sector of the Bjorli disk',async()=>{
 const file=await readFile(new URL('../public/terrain/bjorli-rock.bin',import.meta.url));
 const data=await readRasterTile('fixture',2800*2800*4,undefined,async()=>new Response(file));
 function at(x,z){
  const i=4*((1400+Math.floor(z/80))*2800+1400+Math.floor(x/80));
  return data.subarray(i,i+4);
 }
 assert.equal(at(75600,-46800)[2],255); // mapped scree
 assert.ok(at(-28709,-96729)[1]>=119); // mapped rock
 assert.ok(at(36400,-42800)[0]>150); // steep NHM face
 assert.deepEqual([...at(0,0)],[0,0,0,0]);
 const sectors=Array.from({length:8},()=>[0,0,0,0]);
 for(let z=-104960;z<=104960;z+=160)for(let x=-104960;x<=104960;x+=160){
  const r=x*x+z*z;
  if(r>106000**2){assert.ok(!at(x,z).some(Boolean));continue;}
  if(r<90000**2 || r>105000**2)continue;
  const sector=Math.floor(4*Math.atan2(z,x)/Math.PI+4)%8;
  const pixel=at(x,z);
  for(let k=0;k<4;k++)if(pixel[k])sectors[sector][k]++;
 }
 for(const counts of sectors)assert.ok(counts.every(n=>n>0),counts.join(','));
});

test('rock fragment path reuses gravel and interpolates regional vertex data',()=>{
 assert.match(rockSurfaceWGSL,/fragmentInputs.rockEvidence/);
 assert.doesNotMatch(rockSurfaceWGSL,/textureSample\w*\(rockMap/);
 assert.match(rockSurfaceWGSL,/textureSampleGrad\(field_gravel/);
 assert.match(rockSurfaceWGSL,/rockyArea\*openRock/);
});

import {createRockField,rockCell,rockFade} from '../src/scenery/bjorli/rock-field.js';

test('M41 stable erratics survive tile changes and scree fades before retirement',()=>{
 const bytes=new Uint8Array(2800*2800*4).fill(255);
 let leaders=0;
 for(let i=-13;i<=13;i++){
  const far=rockCell(i,3,bytes,false),near=rockCell(i,3,bytes,true);
  assert.deepEqual(near.slice(0,far.length),far);
  assert.equal(near.length-far.length,27);
  leaders+=far.length;
  for(const stone of near){
   assert.ok(stone.range<=(stone.r>=1.45?1150:395));
   assert.equal(rockFade(stone.range,stone.range),0);
   assert.equal(rockFade(0,stone.range),1);
   assert.ok(rockFade(.999*stone.range,stone.range)<.001);
  }
 }
 assert.ok(leaders>10);
});

test('M41 follows visible triangles, focus and exclusions and releases its single batch',()=>{
 const scene=new FlightWorld(0,0),data=new Uint8Array(2800*2800*4);
 const start=(1400*2800+1400)*4;
 data.fill(255,start,start+4);
 function surface(y){
  const position=floats([0,y,0,1,y,0,0,y,1,1,y,1],3);
  return {bounds:{minX:-100,maxX:200,minZ:-100,maxZ:200},segments:1,
    mesh:{visible:true,geometry:{attributes:{position}}}};
 }
 const focus={patches:[]},eye={x:40,y:10,z:40};
 let land=60,wet=false;
 const field=createRockField({scene,textures:{rocks:{value:{image:{data,width:2800}}}},rings:[surface(3)],focus,
  cover:()=>land,excluded:()=>wet});
 assert.equal(scene.airfieldParts.length,1);
 const mesh=scene.airfieldParts[0];
 field.update(eye,0);
 assert.equal(mesh.count,0);
 field.update(eye,500);
 assert.ok(mesh.count>=27&&mesh.instances.array instanceof Float32Array);
 const y=mesh.instances.array[13];
 focus.patches=[surface(5)];
 field.update(eye,520);
 assert.ok(Math.abs(mesh.instances.array[13]-y-2)<.001);
 wet=true;field.update(eye,540);assert.equal(mesh.count,0);
 wet=false;land=10;field.update(eye,1100);assert.equal(mesh.count,0);
 land=60;field.update(eye,1200);field.update(eye,1700);assert.ok(mesh.visible);
 field.update({...eye,y:3000},1800);assert.equal(mesh.visible,false);
 field.dispose();assert.equal(scene.airfieldParts.length,0);
});

test('M41 primes the instanced material only once without reporting phantom rocks',()=>{
 const scene=new FlightWorld(0,0),eye={x:0,y:0,z:0};
 const textures={rocks:{value:{image:{width:2800,data:new Uint8Array(2800*2800*4)}}},
  gravel:{value:new GroundMap(new Uint8Array(4),1,1)}};
 const field=createRockField({scene,textures,rings:[]});
 const mesh=scene.airfieldParts[0];
 field.update(eye,0);
 assert.equal(field.stats.count,0);
 assert.equal(mesh.count,1);
 assert.ok(mesh.instances.array[13]<-80000);
 const version=mesh.instances.version;
 for(let i=1;i<=60;i++)field.update(eye,i*17);
 assert.equal(mesh.instances.version,version);
 assert.equal(mesh.visible,false);
 assert.equal(mesh.count,0);
 field.dispose();
 textures.gravel.value.dispose();
});

test('fine rock detail stays world-locked, filtered and independently switchable',async()=>{
 // Pin the legacy shader selected with scenery42=0.
 const rockSurfaceWGSL=rockSurfaceShader(false);
 assert.match(rockSurfaceWGSL,/outcropMask=max\(bareFace,rockyArea\*openRock/);
 assert.match(rockSurfaceWGSL,/smoothstep\(\.65,2\.7,footprint\)/);
 assert.match(rockSurfaceWGSL,/sharpStone-softStone/);
 assert.equal(rockSurfaceWGSL.match(/cliffPlanes\(rockUV,/g).length,2);
 const previous=globalThis.location;
 try{
  globalThis.location={search:'?rockDetail=0'};
  const off=await import('../src/rendering/babylon/rock-surface.js?without-detail');
  assert.doesNotMatch(off.rockSurfaceWGSL,/sharpStone/);
  assert.match(off.rockSurfaceWGSL,/let flake=/);
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
});
