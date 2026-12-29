import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createRegionalRoads} from '../src/scenery/regional-roads.js';
import {roadTraffic} from '../src/scenery/road-traffic.js';
import {createTownTransport} from '../src/scenery/andalsnes/andalsnes-transport.js';
import {createMappedScenery} from '../src/scenery/bjorli/mapped-scenery.js';
import {createHash} from 'node:crypto';
import {roadNetwork} from '../src/scenery/norwegian-roads.js';
import {createMoldeBridge,buildBolsoyBridge} from '../src/scenery/molde/molde-bridge.js';

test('transport and its local dependencies are independent of Three.js',()=>{
 const files=new Set(['regional-settlement','bjorli/mapped-scenery','molde/molde-traffic',
  'molde/molde-bridge','andalsnes/andalsnes-transport'].map(name=>new URL('../src/scenery/'+name+'.js',import.meta.url).href));
 for(const file of files){
  const text=readFileSync(new URL(file),'utf8');
  for(const [,id] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]([^'"]+)['"]/g)){
   assert.doesNotMatch(id,/^(?:three(?:\/|$)|@takram\/three-)/,file);
   if(id.startsWith('.')&&/\.[cm]?[jt]s$/.test(id))files.add(new URL(id,file).href);
  }
 }
});

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 const owner={matrixWorld:{elements:Matrix.Translation(51000,500,-44000).m}};
 const draw=()=>{layer.begin();layer.submit(owner,{layers:{mask:1}},owner.transportParts);};
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 return {layer,owner,draw};
}

test('regional cars update the active matrix and colour ranges and hide when empty',t=>{
 const {owner,layer,draw}=fixture(t);
 const fleet=roadTraffic(owner);
 const lane={first:0,n:1,station:0,speed:-20,seed:0,length:100,width:6,x:0,z:0};
 const tile={network:{lanes:[lane],surface:{attributes:{position:{array:new Float32Array([0,0,-3,0,0,3,100,5,-3,100,5,3])}}}}};
 const step=time=>{fleet.update([tile],{x:0,z:0},time);draw();};
 step(1);
 const [body,trim]=owner.transportParts[0].children,mesh=layer.entries.get(body).mesh;
 assert.equal(mesh.thinInstanceCount,1);
 assert.equal(mesh.getWorldMatrix().m[12],51000);
 assert.equal(body.instances.array[12],20);
 const updates=[],upload=mesh.thinInstancePartialBufferUpdate.bind(mesh);
 mesh.thinInstancePartialBufferUpdate=(...args)=>{updates.push(args);upload(...args);};
 step(1.01);assert.equal(updates.length,0);
 const color=body.instances.colors[0];
 lane.seed=1;
 step(2);
 assert.notEqual(body.instances.colors[0],color);
 assert.deepEqual(updates,[['matrix',1,0],['instanceColor',1,0]]);
 assert.deepEqual(body.instances.array,trim.instances.array);
 step(6);assert.equal(mesh.isVisible,false);
 step(13);assert.equal(mesh.isVisible,true);
 assert.equal(layer.entries.get(body).mesh,mesh);
 fleet.dispose();assert.equal(layer.entries.size,0);
});

test('Vågå traffic follows elapsed time across frame rates, culling and return',t=>{
 const {owner,layer,draw}=fixture(t);
 const make=()=>createMappedScenery({scene:owner,name:'VAGA',isReady:()=>true,sampleHeight:(x,z)=>x*.03,
  data:{structures:[],roads:[[0,0,280,100,7,false]]}});
 const a=make(),b=make(),eye={x:0,z:0};
 for(let i=0;i<50;i++)a.update(eye,i/10);
 a.update(eye,5);b.update(eye,5);draw();
 const cars=a.root.children[1];
 assert.equal(cars.count,1);
 assert.deepEqual(cars.instances.array,b.root.children[1].instances.array);
 a.update({x:9000,z:0},6);draw();assert.equal(cars.visible,false);
 a.update(eye,7);draw();assert.equal(cars.visible,true);
 a.dispose();b.dispose();assert.equal(layer.entries.size,0);
});

test('Åndalsnes defers missing anchors, keeps two cabins on opposite lanes and shares geometry',t=>{
 const {owner,layer,draw}=fixture(t);
 let height=null;
 const route={bridges:[],gondola:[[0,0],[.004,0],[.01,0]]};
 const asset={vertices:[[0,0,0],[1,0,0],[0,1,0]],triangles:[[0,1,2,0]]};
 const town=createTownTransport(owner,{lat:0,lon:0},()=>height,route,asset);
 town.update(0);draw();assert.equal(layer.entries.size,0);
 height=0;town.update(365);draw();
 const [a,b,beams]=owner.transportParts[0].children;
 assert.equal(layer.entries.get(a).mesh.geometry,layer.entries.get(b).mesh.geometry);
 assert.ok(beams.count>60);
 assert.ok(Math.abs(a.position.x-1113.2)<1e-6&&Math.abs(b.position.x)<1e-6);
 assert.equal(Math.abs(a.position.z-b.position.z),7);
 town.update(845);draw();
 assert.ok(Math.abs(b.position.x-1113.2)<1e-6&&Math.abs(a.position.x)<1e-6);
 town.dispose();assert.equal(layer.entries.size,0);
});

test('Bolsøy replaces all four batches only when the bank samples change',t=>{
 const {owner,layer,draw}=fixture(t);
 let h=3;
 const bridge=createMoldeBridge(owner,{lat:62.745594,lon:7.267617,elevationM:3},()=>h);
 bridge.update(0);draw();
 const first=owner.transportParts[0];
 assert.ok(Math.abs(first.userData.length-554.59805831)<1e-6);
 assert.equal(layer.entries.size,4);
 bridge.update(3);assert.equal(owner.transportParts[0],first);
 h=5;bridge.update(6);assert.equal(layer.entries.size,0);
 draw();assert.equal(layer.entries.size,4);
 assert.equal(owner.transportParts[0].userData.start.y,5.15);
 bridge.dispose();assert.equal(layer.entries.size,0);
});

test('road and span buffers remain resident while terrain elevations change',t=>{
 const {owner,layer,draw}=fixture(t);
 let h=1;
 const roads=createRegionalRoads(owner,true,false,()=>h);
 const tile={roads:[[0,0,60,0,6,3,0,20,0,0,0,[0,0,60,0,0,60]]],meshes:[]};
 roads.build(tile,1);draw();
 const meshes=tile.meshes.map(p=>layer.entries.get(p).mesh);
 assert.equal(meshes.length,2);
 const geometry=meshes.map(m=>m.geometry);
 h=11;roads.align(tile,2);draw();
 meshes.forEach((m,i)=>{
  assert.equal(m.geometry,geometry[i]);
  assert.equal(m.getVerticesData('position')[1],tile.meshes[i].geometry.attributes.position.getY(0));
 });
 assert.ok(meshes[0].getVerticesData('position')[1]>11);
 const other={roads:[[100,0,160,0,6,3,0,20,0,0,0]],meshes:[]};
 roads.build(other,2);draw();
 const survivor=layer.entries.get(other.street).mesh;
 assert.equal(survivor.material,meshes[0].material);
 roads.drop(tile);draw();
 assert.equal(layer.entries.size,1);
 assert.ok(meshes.every(m=>m.isDisposed()));
 assert.equal(survivor.isVisible,true);
 roads.dispose();assert.equal(layer.entries.size,0);
});

test('M94 road, deck, support and Bolsøy positions, normals and winding are preserved',()=>{
 const height=(x,z)=>8+Math.sin(x*.01)*1.2+Math.cos(z*.015);
 const bridge=buildBolsoyBridge({lat:62.745594,lon:7.267617,elevationM:3},height);
 const road=roadNetwork([[0,0,110,0,8,3,0,20,0,0,0,[0,0,110,0,0,110]],[110,0,130,30,5,1,110,14,9,.25,0]]);
 road.align(height);
 const hash=createHash('sha256');
 for(const g of [...bridge.children.map(m=>m.geometry),road.surface,road.structures]){
  for(const k of ['position','normal'])hash.update(g.attributes[k].array);
  hash.update(g.index.array);
 }
 assert.equal(hash.digest('hex'),'61d1770e641b69653678be1e16cee28e60b41a4dffa1737d5393229b4c1a9221');
 bridge.dispose();road.surface.dispose();road.structures.dispose();
});
