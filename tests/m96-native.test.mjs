import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {packSceneryCasters} from '../src/rendering/babylon/scenery-shadows.js';
import {GroundPart,attachGround} from '../src/scenery/airfield/ground.js';
import {createWindsock} from '../src/scenery/airfield/windsock.js';
import {cylinder,hoop} from '../src/scenery/airfield/hardware.js';
import {kyllingBridge} from '../src/scenery/bjorli/kylling-bridge.js';
import {createClubParking} from '../src/scenery/bjorli/bjorli-parking.js';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const owner={matrixWorld:{elements:Matrix.Translation(51000,580,56000).m},updateWorldMatrix(){}};
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const draw=()=>{layer.begin();layer.submit(owner,{layers:{mask:1}});};
 return {scene,owner,layer,draw};
}

test('Kyllingbrua retains all three authored groups, stone finishes and indexed faces at a regional origin',t=>{
 const {scene,owner,layer,draw}=fixture(t);
 const bytes=readFileSync(new URL('../assets/source/bjorli/kyllingbrua.glb',import.meta.url));
 const bridge=attachGround(owner,kyllingBridge(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
 bridge.position.set(-9630,258.74-583,-11476);
 draw();
 const draws=bridge.children.map(p=>layer.entries.get(p).mesh);
 assert.equal(draws.length,16);
 assert.equal(new Set(draws.map(m=>m.name)).size,3);
 assert.equal(new Set(draws.map(m=>m.material)).size,11);
 assert.equal(draws.reduce((n,m)=>n+m.getTotalIndices(),0),58068);
 assert.equal(draws.reduce((n,m)=>n+m.getTotalVertices(),0),38712);
 for(const mesh of draws){
  const p=mesh.getWorldMatrix().getTranslation();
  assert.ok(Vector3.Distance(p,new Vector3(41370,255.74,44524))<.001);
  assert.equal(mesh.receiveShadows,true);
  assert.ok(mesh.isVisible);
 }
 bridge.visible=false;draw();
 assert.ok(draws.every(m=>!m.isVisible));
 bridge.dispose();
 assert.equal(owner.airfieldParts.length,0);
 assert.equal(scene.geometries.length,0);
 assert.equal(layer.entries.size,0);
});

test('nested equipment keeps the shadow transform aligned with its native draw and excludes contact decals',t=>{
 const {owner,layer,draw}=fixture(t);
 const parent=attachGround(owner,new GroundPart()),parking=createClubParking();
 parent.position.set(240,2,230);
 parent.rotation.y=2.602;
 parent.add(parking);
 draw();
 const mesh=layer.entries.get(parking).mesh;
 const eye=new Vector3(51240,582,56230),cache={};
 const batch=packSceneryCasters([parent],eye,null,cache);
 assert.equal(batch.count,1);
 assert.equal(batch.indices.length,mesh.getTotalIndices());
 const local=mesh.getVerticesData('position');
 const world=mesh.getWorldMatrix();
 for(let i=0;i<local.length;i+=177){
  const p=Vector3.TransformCoordinates(Vector3.FromArray(local,i),world);
  assert.ok(Vector3.Distance(p,Vector3.FromArray(batch.positions,i))<.004);
 }
 assert.equal(packSceneryCasters([parent],eye,null,cache),null);
 parent.position.y+=3;
 const refit=packSceneryCasters([parent],eye,null,cache);
 assert.equal(refit.positions[1]-batch.positions[1],3);
 parking.visible=false;
 assert.equal(packSceneryCasters([parent],eye).count,0);
 parent.dispose();
});

test('windsock samples at world height and reuses Babylon fabric buffers across pressure changes',t=>{
 const {owner,layer,draw}=fixture(t);
 const parent=attachGround(owner,new GroundPart());
 parent.position.set(240,1,230);parent.rotation.y=Math.PI/2;
 const sock=createWindsock({height:5});
 parent.add(sock.root);sock.root.position.x=10;
 sock.update(0,eye=>{
  assert.deepEqual(eye.asArray(),[51240,586,56220]);
  return {east:0,north:0};
 });
 draw();
 const cloth=[...layer.entries.values()].find(e=>e.mesh.name==='Windsock fabric').mesh;
 const p=cloth.getVertexBuffer('position'),n=cloth.getVertexBuffer('normal'),indices=cloth.getIndices();
 const before=cloth.getVerticesData('position').slice();
 sock.update(.5,()=>({east:12,north:0}));draw();
 assert.equal(cloth.getVertexBuffer('position'),p);
 assert.equal(cloth.getVertexBuffer('normal'),n);
 assert.equal(cloth.getIndices(),indices);
 assert.notDeepEqual(cloth.getVerticesData('position'),before);
 sock.dispose();
 assert.equal(layer.entries.size,0);
});

test('mast, cones and windsock hoop face outward in the right-handed scene',()=>{
 for(const g of [cylinder(.045,.065,4.8,12),cylinder(0,.15,.5,16),hoop(.3,.014,6,20)]){
  const at=i=>Vector3.FromArray(g.attributes.position.array,i*3);
  for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=g.index.array.slice(i,i+3);
   const n=Vector3.Cross(at(b).subtract(at(a)),at(c).subtract(at(a)));
   assert.ok(Vector3.Dot(n,Vector3.FromArray(g.attributes.normal.array,3*a))>=-1e-7);
  }
  g.dispose();
 }
});
