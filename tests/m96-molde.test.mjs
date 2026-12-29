import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Scene} from '@babylonjs/core/scene.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {attachGround} from '../src/scenery/airfield/ground.js';
import {bakedLandmark} from '../src/scenery/baked-landmark.js';
import {createFerryDeckCars} from '../src/scenery/ferry-deck-cars.js';
import {createMoldeLandmarks} from '../src/scenery/molde/molde-landmarks.js';

test('Molde landmarks, quay sectors and ferry thin instances release native draws',async t=>{
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const origin={matrixWorld:{elements:Matrix.Translation(700,100,300).m}},site={lat:62.745594,lon:7.267617,elevationM:3};
 const landmarks=createMoldeLandmarks(origin,site,()=>10);
 landmarks.update(1);
 assert.equal(origin.airfieldParts.length,32);
 const deck=attachGround(origin,createFerryDeckCars(true));
 const draw=()=>{layer.begin();layer.submit(origin,{layers:{mask:1}});};
 draw();
 // M95 native-space comparison, counting unique templates once per material.
 assert.equal(layer.entries.size,142);
 let vertices=0;
 for(const part of layer.entries.keys())vertices+=part.geometry.index.count;
 assert.equal(vertices,345405);
 for(const part of deck.children){
  const {mesh}=layer.entries.get(part);
  assert.equal(mesh.thinInstanceCount,50);
  assert.equal(mesh.getWorldMatrix().m[12],700);
 }
 assert.equal(deck.children[0].instances.colors.length,200);
 const bytes=await readFile(new URL('../public/molde-quays.glb',import.meta.url));
 const quays=attachGround(origin,bakedLandmark(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),false));
 assert.equal(quays.children.length,11);
 assert.equal(quays.children.reduce((sum,p)=>sum+p.geometry.index.count,0),99144);
 draw();
 for(const part of quays.children){
  const mesh=layer.entries.get(part).mesh;
  assert.equal(mesh.useVertexColors,true);
  assert.ok(mesh.getVerticesData('color').every(value=>value>=0&&value<=1));
 }
 quays.dispose();deck.dispose();landmarks.dispose();
 assert.equal(origin.airfieldParts.length,0);
 assert.equal(layer.entries.size,0);
 assert.equal(scene.meshes.length,0);
 assert.equal(scene.geometries.length,0);
});
