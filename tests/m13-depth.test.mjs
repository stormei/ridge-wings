import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {localBuildings,vergePosts} from '../src/scenery/bjorli/bjorli-village-depth.js';
import {createMappedScenery} from '../src/scenery/bjorli/bjorli-scenery.js';
import {BJORLI_BUILDINGS} from '../src/scenery/bjorli/bjorli-airfield.js';
import {BJORLI_VEGETATION_EXCLUSIONS as data} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {BJORLI_RUNWAY as r} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {isBjorliApronArea} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';

test('guide posts stay on mapped 11 m shoulders, outside the runway, apron and crossroads',()=>{
 const buildings=localBuildings(data.structures);
 const posts=vergePosts(data.roads,buildings);
 assert.ok(posts.length>10);
 assert.deepEqual(posts,vergePosts(data.roads,buildings));
 const a=r.headingDeg*Math.PI/180;
 for(const [x,z] of posts){
  assert.ok(Math.hypot(x,z)<=1500);
  assert.ok(!isBjorliApronArea(x,z));
  const u=x-r.centerX,v=z-r.centerZ;
  assert.ok(Math.abs(u*Math.cos(a)+v*Math.sin(a))>=55||Math.abs(u*Math.sin(a)-v*Math.cos(a))>=500);
 }
 const road=[-82,-300,82,-300,11,0];
 const cross=[-20.5,-340,-20.5,-280,5,0];
 assert.equal(vergePosts([road],[]).length,8);
 assert.equal(vergePosts([road,cross],[]).length,6);
 assert.deepEqual(vergePosts([[0,0,100,100,5,0]],[]),[]);
});

test('contact follows rotated walls, excludes custom facilities and releases both batches',t=>{
 const structures=[[20,-80,13,8,.41,5],[2200,0,8,10,6,0],
  ...BJORLI_BUILDINGS.map(b=>[b.mapX,b.mapZ,10,10,0,5])];
 assert.deepEqual(localBuildings(structures),structures.slice(0,1));
 const previous=globalThis.location;
 t.after(()=>{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;});
 for(const search of ['','?scenery12=0','?scenery13=0']){
  globalThis.location={search};
  const scene=new Scene(),height=(x,z)=>x*.03+z*.01;
  const mapped=createMappedScenery({scene,name:'BJORLI',terrainRings:[],data:{structures,roads:[]},
    sampleHeight:height,isReady:()=>true});
  mapped.update(null,0);
  const details=mapped.root.buildingParts.find(m=>m.name==='BJORLI_EAVES_AND_POSTS');
  const contact=mapped.root.buildingParts.find(m=>m.name==='Bjorli baked building ground contact');
  assert.equal(!!details,!search);
  assert.equal(!!contact,!search);
  let disposed=0;
  if(!search){
   const attr=contact.geometry.attributes.position;
   for(let i=0;i<attr.count;i++)
    assert.ok(Math.abs(attr.getY(i)-height(attr.getX(i),attr.getZ(i))-.205)<1e-5);
   assert.ok(details.geometry.attributes.position.array.every(Number.isFinite));
   for(const resource of [details.material,contact.material])
    resource.addEventListener('dispose',()=>disposed++);
   contact.material.map.onDisposeObservable.add(()=>disposed++);
  }
  mapped.dispose();
  assert.equal(disposed,search?0:3);
  if(!search){
   assert.equal(details.geometry,null);
   assert.equal(contact.geometry,null);
  }
 }
});

test('road drape respects a bounded lift, revision gate and return to the original height',async()=>{
 const {roadConformance}=await import('../src/scenery/bjorli/bjorli-roads.js');
 const {BufferGeometry,Float32BufferAttribute}=await import('three');
 function geometry(points){
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  return g;
 }
 const road=geometry([0,.12,0,.9,.12,.9,2001,1,2001]);
 const terrain=geometry([0,0,0,1,1,0,0,1,1,1,2,1]);
 const ring={mesh:{geometry:terrain,visible:true},zoom:18,segments:1,bounds:{minX:0,maxX:1,minZ:0,maxZ:1}};
 const update=roadConformance(road,[ring]);
 assert.ok(update('near'));
 assert.ok(Math.abs(road.attributes.position.getY(0)-.18)<1e-6);
 assert.ok(Math.abs(road.attributes.position.getY(1)-.82)<1e-6);
 assert.equal(road.attributes.position.getY(2),1);
 ring.mesh.visible=false;
 assert.equal(update('near'),false);
 assert.ok(update('far'));
 assert.ok(Math.abs(road.attributes.position.getY(1)-.12)<1e-6);
 road.dispose();terrain.dispose();
});

test('standard terrain shadow atlas needs both local budget and M13 selection',async t=>{
 const {readFile}=await import('node:fs/promises');
 const {NullEngine}=await import('@babylonjs/core/Engines/nullEngine.js');
 const {Scene:BabylonScene}=await import('@babylonjs/core/scene.js');
 const {loadTakramAssets}=await import('../src/rendering/babylon/takram.js');
 const {createBabylonSky}=await import('../src/rendering/babylon/sky.js');
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const assets=await loadTakramAssets(async url=>{
  const b=await readFile(url);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 });
 for(const [localBudget,terrainShadows] of [[false,true],[true,false],[true,true]]){
  const scene=new BabylonScene(engine);
  const sky=createBabylonSky(scene,assets,{localBudget,terrainShadows});
  const atlases=()=>scene.textures.filter(t=>t.name==='Bjorli ridge sunlight');
  assert.equal(!!sky.ridge,localBudget&&terrainShadows);
  assert.equal(atlases().length,localBudget&&terrainShadows?1:0);
  sky.dispose();
  assert.equal(atlases().length,0);
  scene.dispose();
 }
});
