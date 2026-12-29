import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Plane} from '@babylonjs/core/Maths/math.plane.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createWater} from '../src/rendering/babylon/water.js';
import {lakeGeometry,waterGrid,syncWaterVisibility} from '../src/rendering/babylon/water-geometry.js';

test('marine grid retains the original vertex spacing, winding and diagonals',()=>{
 const {positions,indices}=waterGrid(2,2,128);
 assert.equal(positions.length,129*129*3);
 let k=0;
 for(let i=0;i<129*129;i++){
  const row=Math.floor(i/129),col=i%129;
  assert.equal(positions[3*i],col/64-1);
  assert.equal(positions[3*i+1],1-row/64);
  assert.equal(positions[3*i+2],0);
  if(row===128||col===128)continue;
  for(const index of [i,i+129,i+1,i+129,i+130,i+1])assert.equal(indices[k++],index);
 }
 assert.equal(k,indices.length);
});

test('lake triangles preserve closed shores, islands and offsets across disconnected polygons',()=>{
 const polygons=[
  {outer:[[1,2],[1,16],[9,16],[9,2],[1,2]],holes:[[[3,4],[7,4],[7,8],[3,8],[3,4]]]},
  {outer:[[30,15],[33,18],[29,21]],holes:[]},
 ];
 // Captured from the M90 closed-shore reference before retiring its geometry library.
 const {positions,indices}=lakeGeometry(polygons);
 assert.deepEqual([...positions],[1,-2,0,9,-2,0,9,-16,0,1,-16,0,3,-4,0,3,-8,0,7,-8,0,7,-4,0,30,-15,0,33,-18,0,29,-21,0]);
 assert.deepEqual([...indices],[3,5,4,6,5,3,0,3,4,6,3,2,1,0,4,7,6,2,1,4,7,7,2,1,9,8,10]);
});

test('streamed lake batches retain the regional transform and release only their own geometry',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 scene.useRightHandedSystem=true;
 const site={elevationM:3,waterElevationM:12};
 const water=createWater(null,{scene},site);
 const surface=water.mesh.material;
 site.waterFrame={x:89000,z:-44100,sx:1.02};
 const positions=new Float32Array([100,32.06,42,100,32.06,46,106,32.06,42]);
 const tile=water.createLake({key:'tile',positions,indices:new Uint32Array([0,1,2])});
 assert.equal(tile.material,surface);
 assert.equal(tile.sideOrientation,Material.CounterClockWiseSideOrientation);
 const point=Vector3.TransformCoordinates(Vector3.FromArray(positions),tile.computeWorldMatrix(true));
 assert.ok(Vector3.Distance(point,new Vector3(89102,29.06,-44058))<1e-5);
 const planes=Array.from({length:6},()=>new Plane(-1,0,0,500));
 syncWaterVisibility(scene,planes,true);
 assert.equal(tile.layerMask,0);
 assert.equal(water.mesh.layerMask,scene.defaultRenderableLayerMask);
 tile.alwaysSelectAsActiveMesh=true;
 syncWaterVisibility(scene,planes,true);
 assert.equal(tile.layerMask,scene.defaultRenderableLayerMask);
 syncWaterVisibility(scene,planes,false);
 assert.equal(tile.layerMask,0);
 tile.dispose();
 assert.equal(scene.flightWater.size,1);
 assert.ok(scene.materials.includes(surface));
 assert.ok(!water.mesh.isDisposed());
 water.dispose();
 assert.ok(!scene.materials.includes(surface));
 assert.equal(scene.meshes.length,0);
 assert.equal(scene.flightWater.size,0);
});
