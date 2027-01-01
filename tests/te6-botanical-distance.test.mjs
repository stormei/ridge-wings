import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {crownTile,crownCutoff} from '../src/scenery/vegetation/crown-atlas.js';

globalThis.location={search:'?location=molde'};
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('global botanical shading follows the loaded pack outside ENLB',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:'ENML'},cinematicTrees});
  for(const source of materials){
   const level=source.forestLevel;
   Object.assign(source.userData,{botanical:true,te3Forest:false,bjorliForest:false,naturalFlora:false,floraDetail:true});
   const {vertexSource:v,fragmentSource:f}=createForestShader(scene,source,x=>x).material.shaderPath;
   assert.equal(f.includes('let standRegion:f32=1.;'),level<4);
   assert.equal(f.includes('let needles79='),level===0);
   assert.equal(f.includes('let gaps=smoothstep('),level===1);
   assert.equal(v.includes('let canopyDepth='),level<2);
   if(level===2||level===3){
    assert.equal(f.includes('sideWeight=min(sideWeight,1.-sideWeight)'),cinematicTrees);
    assert.equal(f.includes('let coverageCut=select(.215,mix(.215,.4,smoothstep(1.,3.,mip)),kind<5)'),!cinematicTrees);
   }
  }
 }
});

test('nearest azimuth first preserves the two-view blend at shared elevations',()=>{
 for(let i=0;i<=256;i++){
  const side=i/256,weight=Math.min(side,1-side);
  for(const a of [0,.1,.45,.82,1])for(const b of [0,.03,.72,1]){
   const [first,last]=side>.5?[b,a]:[a,b];
   assert.ok(Math.abs(first*(1-weight)+last*weight-(a*(1-side)+b*side))<1e-12);
  }
 }
});

for(const film of [false,true])test((film?'cinematic':'standard')+' filtered botanical crowns preserve projected area by species',t=>{
 const atlas=inflateSync(readFileSync('public/vegetation/botanical-'+(film?'cinematic-':'')+'crowns.bin'));
 const width=(film?24:8)*crownTile;
 // Box mip 4 has one sample per 16x16 source texels. Test all forms and
 // elevations separately from reprojection, wind and camera movement.
 const cutoff=film?crownCutoff:.4;
 for(let kind=0;kind<5;kind++){
  let native=0,coarse=0,legacy=0;
  for(let y=0;y<atlas.length/(width*4);y+=16){
   for(let slot=kind;slot<width/crownTile;slot+=film?6:8){
    for(let x=slot*crownTile;x<(slot+1)*crownTile;x+=16){
     let sum=0;
     for(let j=y;j<y+16;j++)for(let i=x;i<x+16;i++)sum+=atlas[4*(j*width+i)+3];
     native+=sum/255;
     if(sum>=256*255*cutoff)coarse+=256;
     if(sum>=256*255*.215)legacy+=256;
    }
   }
  }
  t.diagnostic(JSON.stringify({kind,ratio:coarse/native,legacy:legacy/native}));
  assert.ok(Math.abs(coarse/native-1)<.10);
  if(!film)assert.ok(Math.abs(coarse-native)<Math.abs(legacy-native));
 }
});
