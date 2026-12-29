import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createTerrainPlaceLabels} from '../src/scenery/terrain/terrain-place-labels.js';
import {createTerrainLightingTrial} from '../src/scenery/terrain/terrain-lighting-trial.js';
import {createVossGrassDetail} from '../src/scenery/voss/voss-grass-detail.js';
import {createVossRgbTexture} from '../src/scenery/voss/voss-rgb-texture.js';

test('terrain and ground sampling modules have no direct legacy renderer imports',async()=>{
 for(const folder of ['terrain','voss','bjorli']){
  const base=new URL('../src/scenery/'+folder+'/',import.meta.url);
  const files=folder==='bjorli'?['bjorli-ground-mask.js','bjorli-ground-material.js','bjorli-approach-imagery.js']:await readdir(base);
  for(const file of files.filter(f=>f.endsWith('.js'))){
   assert.doesNotMatch(await readFile(new URL(file,base),'utf8'),/['"](?:three(?:\/|['"])|@takram\/)/,file);
  }
 }
});

test('terrain labels follow the camera between tile updates, retain pixel size and release their maps',async t=>{
 const previous=globalThis.document;
 const ctx={measureText:()=>({width:100}),beginPath(){},roundRect(){},fill(){},fillText(){},fillRect(){},arc(){}};
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const scene={},camera={position:new Vector3(0,0,50),getEffectiveFOV:()=>90,updateWorldMatrix(){},
  matrixWorld:{elements:Matrix.Translation(0,0,50).m},matrixWorldInverse:{elements:Matrix.Translation(0,0,-50).m},
  projectionMatrix:{elements:Matrix.PerspectiveFovRH(Math.PI/2,1,.1,10000).m}};
 const labels=createTerrainPlaceLabels(scene,{lat:63,lon:9},()=>-10,{
  '../../../scenery-place-data/31_4.json':async()=>[['Bjorli',63,9,10]]
 });
 labels.update(true,0,camera,1000);
 await new Promise(resolve=>setImmediate(resolve));
 labels.update(true,251,camera,1000);
 const [root]=scene.airfieldParts;
 assert.equal(root.children.length,1);
 const [flag]=root.children;
 flag.updateWorld(Matrix.IdentityReadOnly);
 assert.ok(Math.abs(flag.world.m[0]-6.8)<.00001);
 camera.matrixWorld.elements=Matrix.RotationZ(Math.PI/2).m;
 camera.matrixWorldInverse.elements=Matrix.Translation(0,0,-100).m;
 flag.updateWorld(Matrix.IdentityReadOnly);
 assert.ok(Math.abs(flag.world.m[1]-13.6)<.00001);
 let released=false;
 flag.material.map.onDisposeObservable.add(()=>released=true);
 labels.dispose();
 assert.equal(scene.airfieldParts.length,0);
 assert.ok(released);
});

test('native terrain lighting keeps both shadow matrices independent and invalidates absent data',()=>{
 const camera={matrixWorld:{elements:Matrix.Translation(5,3,1).m},updateWorldMatrix(){}};
 const trial=createTerrainLightingTrial(camera);
 const matrices=[Matrix.Translation(3,0,0),Matrix.Translation(4,0,0)];
 trial.sync({sun:Vector3.Up(),radius:6360000,elevation:583,shadow:{map:{},cascadeCount:2,matrices,topHeight:1500}});
 const u=trial.uniforms;
 assert.deepEqual(u.groundMainCamera.value.asArray(),[5,3,1]);
 assert.deepEqual(u.groundShadowMatrix.value.map(m=>m.m[12]),[3,4]);
 assert.equal(u.groundShadowReady.value,1);
 trial.sync({});
 assert.equal(u.groundShadowReady.value,0);
 trial.dispose();
});

test('Voss maps retain colour and data sampling and publish readiness on completion',async t=>{
 const jobs=[];
 const loader={load(url,done){
  const map={url};
  jobs.push(()=>done(map));
  return map;
 }};
 const {uniforms:u}=createVossGrassDetail({headingDeg:0,runwayM:1000,widthM:20},loader);
 assert.equal(u.vossFieldColor.value.colorSpace,'srgb');
 assert.equal(u.vossFieldNormal.value.colorSpace,'');
 assert.equal(u.vossFieldArm.value.tile,true);
 jobs.shift()();jobs.shift()();
 assert.equal(u.vossFieldReady.value,0);
 jobs.shift()();
 assert.equal(u.vossFieldReady.value,1);
 t.mock.method(globalThis,'fetch',async()=>Response.json({bounds:{west:1,north:2,east:3,south:4}}));
 const rgb=createVossRgbTexture('voss',loader);
 await new Promise(resolve=>setImmediate(resolve));
 jobs.shift()();
 await rgb.ready;
 assert.equal(rgb.uniforms.vossRgbReady.value,1);
 assert.equal(rgb.uniforms.vossRgbImage.value.colorSpace,'srgb');
});
