import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';
import {terrainTile,createTerrainLayer} from '../src/rendering/babylon/terrain.js';
import {coveredBaseTile} from '../src/rendering/babylon/terrain-pages.js';
import {packedTerrainRows} from '../src/rendering/babylon/scenery-visibility.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {FlightView} from '../src/rendering/babylon/camera.js';

function patch(n){
 const p=[],index=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
  p.push(x,0,z);
  // An empty band plus a partial final band and shoreline triangles.
  if(x===n||z===n||z>=32&&z<64)continue;
  const a=z*(n+1)+x,b=a+1,c=a+n+1;
  if(a%5)index.push(a,c,b);
  if(b%7)index.push(b,c,c+1);
 }
 const g=terrainSurface(p,[],[],[],index);
 g.computeVertexNormals();
 return terrainTile(g,{userData:{},bind:()=>null,dispose(){}},-.75);
}

test('base DEM suppression requires a fresh box strictly inside the shader hole',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),dataset={};
 const calls=[],renderer={scene,frame:1,domElement:{dataset},
  frustum:{intersectsSphere:()=>true},sceneryVisibility:{add:mesh=>calls.push(mesh)}};
 const layer=createTerrainLayer(renderer),tile=patch(16);
 t.after(()=>{layer.dispose();scene.dispose();engine.dispose();});
 tile.userData.baseTerrain=true;
 layer.add(tile);
 const submit=()=>{calls.length=0;layer.submit({layers:{mask:1}});return calls.length;};
 const data=tile.material.userData;
 data.clipMin=new Vector2(-3,-3);data.clipMax=new Vector2(19,19);
 assert.equal(submit(),0);
 assert.equal(scene.meshes.length,0);
 assert.equal(JSON.parse(dataset.terrainPages).covered,1);
 data.clipMin.x=-2;
 assert.equal(submit(),1);
 const first=calls[0];
 data.clipMin.x=-3;
 assert.equal(submit(),0);
 assert.equal(first.isVisible,false);
 data.clipMax.y=-1;
 assert.equal(submit(),1);
 assert.equal(calls[0],first);
 data.clipMax.y=19;
 tile.geometry.attributes.position.needsUpdate=true;
 assert.equal(coveredBaseTile(tile),false);
 layer.remove(tile);
 assert.equal(scene.meshes.length,0);
});

test('packed metadata encloses every indexed triangle and stays isolated from mirrors and cube faces',()=>{
 const tile=patch(99),g=tile.geometry;
 const camera=new PilotCamera(75,1,1,2000);
 camera.position.set(50,150,50);camera.up.set(0,0,-1);camera.lookAt(50,0,50);
 const source=g.index.array;
 enableTerrainVisibility(tile,99,camera,true);
 function draw(view){
  const info=tile.onBeforeRender(null,null,view,g,tile.material);
  const {start,count}=g.drawRange;
  const indices=g.index.array.slice(start,start+count);
  tile.onAfterRender();
  assert.equal(g.index.array,source);
  return {info,indices,start};
 }
 const main=new FlightView().sync(camera);
 const {info,indices,start}=draw(main);
 assert.equal(start,0);
 assert.deepEqual(indices,source);
 const {size,data}=packedTerrainRows(info);
 assert.equal(size,3);
 let first=0;
 for(let i=0;i<size;i++){
  const begin=data[8*i+3],end=data[8*i+7];
  assert.equal(begin,first);assert.equal(end%3,0);
  for(let j=begin;j<end;j++)for(let k=0;k<3;k++){
   const v=g.attributes.position.array[indices[j]*3+k];
   if(Math.abs(v-data[8*i+k])>data[8*i+4+k])assert.fail('band lost a triangle corner');
  }
  first=end;
 }
 assert.equal(first,source.length);
 assert.equal(draw({...main,source:null,mirrorMinY:12}).indices.length,0);
 assert.equal(draw({isCubeCamera:true}).start,2*source.length);
 assert.equal(draw(main).info,info);
 g.attributes.position.setY(0,33);g.attributes.position.needsUpdate=true;
 const revised=draw(main).info;
 assert.notEqual(revised,info);
 assert.ok(packedTerrainRows(revised).data[5]>10);
 tile.material.userData.clipMin=new Vector2(-8,-8);
 tile.material.userData.clipMax=new Vector2(120,50);
 const clipped=draw(main);
 assert.notEqual(clipped.info,revised);
 assert.equal(clipped.info.count,clipped.indices.length);
 assert.ok(clipped.info.count<source.length);
});

test('a changed packed range updates Babylon before restoring the picking indices',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),dataset={};
 const tile=patch(99),source=tile.geometry.index.array,camera=new PilotCamera(70,1,1,1000);
 camera.position.set(50,160,50);camera.up.set(0,0,-1);camera.lookAt(50,0,50);
 const submissions=[],renderer={scene,frame:1,domElement:{dataset},
  frustum:{intersectsSphere:()=>true},sceneryVisibility:{add:(mesh,part,info)=>{
   assert.equal(part.geometry.index.array,source);
   assert.equal(mesh.subMeshes[0].indexCount,info.count);
   submissions.push(info);
  }}};
 const layer=createTerrainLayer(renderer);
 t.after(()=>{layer.dispose();scene.dispose();engine.dispose();});
 enableTerrainVisibility(tile,99,camera,true);
 layer.add(tile);
 layer.submit(new FlightView().sync(camera));
 renderer.frame=60;
 camera.position.set(50,10,50);camera.lookAt(50,0,5);
 layer.submit(new FlightView().sync(camera));
 assert.equal(submissions.length,2);
 assert.ok(submissions[0].count>submissions[1].count);
 assert.equal(JSON.parse(dataset.terrainPages).ringCandidates,2);
 layer.remove(tile);
 assert.equal(scene.meshes.length,0);
});
