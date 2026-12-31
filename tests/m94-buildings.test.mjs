import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {packSceneryCasters} from '../src/rendering/babylon/scenery-shadows.js';
import {BuildingBatch,alignBuildings,retireBuilding} from '../src/scenery/buildings.js';
import {stageHouses,regionalWalls} from '../src/scenery/regional-buildings.js';
import {createUrbanCells,urbanGeometry} from '../src/scenery/molde/molde-urban.js';
import {createSchanisBuildings} from '../src/scenery/schanis-buildings.js';
import {mappedBuildings} from '../src/scenery/bjorli/mapped-buildings.js';

test('building generators, finish shaders and native submission are independent of Three.js',()=>{
 const files=new Set(['scenery/regional-buildings','scenery/bjorli/mapped-buildings',
  'scenery/bjorli/bjorli-village-depth','scenery/bjorli/secondary-buildings',
  'scenery/andalsnes/andalsnes-buildings','scenery/molde/molde-roof-imagery',
  'scenery/schanis-buildings','rendering/babylon/airfield','rendering/babylon/urban-buildings',
  'rendering/babylon/norwegian-buildings'].map(name=>new URL('../src/'+name+'.js',import.meta.url).href));
 files.add(new URL('../src/scenery/aro/aro-observed-roof.mjs',import.meta.url).href);
 for(const file of files){
  const text=readFileSync(new URL(file),'utf8');
  for(const [,id] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]([^'"]+)['"]/g)){
   assert.doesNotMatch(id,/^(?:three(?:\/|$)|@takram\/three-)/,file);
   if(id.startsWith('.')&&/\.[cm]?[jt]s$/.test(id))files.add(new URL(id,file).href);
  }
 }
});

const site={lon:7,lat:62};
const house={id:1,kind:'house',home:true,roof:'gabled',x:5,z:5,h:6,
 p:[[7,62],[7.0002,62],[7.0002,61.9999],[7,61.9999]]};
function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 const owner={matrixWorld:{elements:Matrix.Identity().m},traverseVisible(fn){fn(this);}};
 const draw=()=>{layer.begin();layer.submit(owner,{layers:{mask:1}},owner.buildingParts);};
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 return {scene,layer,owner,draw};
}

test('regional batch shares the shadow geometry and realigns only affected houses',t=>{
 const {scene,layer,owner,draw}=fixture(t);
 const walls=regionalWalls(true),tile={buildings:Array.from({length:25},(_,x)=>({...house,x})),ranges:[],batch:new BuildingBatch()};
 const step=()=>stageHouses(tile,owner,site,()=>0,walls);
 assert.equal(step(),false);assert.equal(tile.ranges.length,24);assert.equal(owner.buildingParts,undefined);
 assert.equal(step(),true);assert.equal(owner.buildingParts.length,1);
 const part=tile.houses,proxy=new Mesh('Shadow',scene);
 packSceneryCasters([owner],{x:0,y:0,z:0},source=>{layer.shareGeometry(proxy,source);return true;});
 draw();
 const mesh=layer.entries.get(part).mesh,geometry=mesh.geometry;
 assert.equal(geometry,proxy.geometry);
 assert.ok(geometry.isVerticesDataPresent('facadeDetail')&&geometry.isVerticesDataPresent('roofDetail'));
 const normal=geometry.getVertexBuffer('normal'),p=part.geometry.attributes.position;
 const old=p.getY(0),other=p.getY(tile.ranges[1].start);
 assert.equal(alignBuildings(part.geometry,tile.ranges,x=>x?0:8,.08),true);
 draw();
 assert.equal(mesh.geometry,geometry);assert.equal(geometry.getVertexBuffer('normal'),normal);
 assert.equal(p.getY(0),Math.fround(old+8));assert.equal(p.getY(tile.ranges[1].start),other);
 assert.equal(alignBuildings(part.geometry,tile.ranges,x=>x?0:8.01,.08),false);
 retireBuilding(part);assert.equal(layer.entries.size,0);
 assert.equal(geometry.isDisposed(),false);
 proxy.dispose();assert.ok(geometry.isDisposed());walls.dispose();
});

test('city heights preserve topology while a return after eviction builds fresh GPU buffers',t=>{
 const {layer,owner,draw}=fixture(t);
 let h=1;
 const cells=createUrbanCells(owner,site,()=>h,[house],urbanGeometry,'Test');
 const here={x:0,z:0};
 cells.update(0,here);draw();
 const part=owner.buildingParts[0],mesh=layer.entries.get(part).mesh;
 const p=part.geometry.attributes.position,y=p.getY(0);
 h=10;cells.update(21,here);draw();
 assert.equal(layer.entries.get(part).mesh,mesh);
 assert.equal(p.getY(0),Math.fround(y+9));
 cells.update(22,{x:10000,z:0});assert.ok(mesh.isDisposed());
 cells.update(42,here);draw();assert.equal(layer.entries.size,1);
 cells.dispose();assert.equal(layer.entries.size,0);
});

test('thin-instance colours and replacements survive a translated arrival',t=>{
 const {owner,layer,draw}=fixture(t);
 owner.matrixWorld.elements=Matrix.Translation(48000,-500,50000).m;
 const buildings=mappedBuildings(owner,'VAGA',[[5,8,10,12,.3,6]],()=>4);
 assert.deepEqual(owner.buildingParts.filter(p=>p.material.userData.roofSurface).map(p=>p.name),['VAGA_ROOFS']);
 draw();
 for(const {mesh} of layer.entries.values()){
  assert.equal(mesh.thinInstanceCount,1);
  assert.ok(mesh.isVerticesDataPresent('instanceColor'));
  assert.equal(mesh.getWorldMatrix().m[12],48000);
 }
 assert.equal(layer.entries.size,2);
 buildings.hide(0);draw();
 for(const part of [...owner.buildingParts]){
  assert.equal(part.instances.array[0],0);assert.equal(layer.entries.get(part).version,1);
  part.dispose();
 }
 assert.equal(layer.entries.size,0);
});

test('Schänis keeps one finite batch and releases it on departure',t=>{
 const {owner,layer,draw}=fixture(t);
 const town=createSchanisBuildings({scene:owner,isReady:()=>true,sampleHeight:()=>10});
 town.update();draw();
 assert.equal(town.root.material.userData.roofSurface,true);
 assert.equal(layer.entries.size,1);
 assert.ok(town.root.geometry.attributes.position.array.every(Number.isFinite));
 town.dispose();assert.equal(layer.entries.size,0);
});
