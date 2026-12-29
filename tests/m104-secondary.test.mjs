import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {testScene,FlightMaterial} from './flight-part-fixture.mjs';
import {loadGltfMaterials} from '../src/aircraft/gltf-materials.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {preparePa18,PA18} from '../src/aircraft/powered/pa18-aircraft.js';
import {prepareP51,P51} from '../src/aircraft/powered/p51-aircraft.js';
import {block,pin,turned,roundedBlock,rolledPlate,roundTube,centreline} from '../scripts/as33-authoring-geometry.mjs';

test('a packed image can supply different colour spaces, samplers and animated UVs without sharing mutable state',async()=>{
 let closes=0;
 const json={images:[{}],textures:[{source:0,sampler:0}],samplers:[{minFilter:9987,wrapS:33071,wrapT:33648}],
  materials:[{name:'Panel',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:0}},normalTexture:{index:0,texCoord:1}}]};
 const set=await loadGltfMaterials({json,imageDecoder:()=>({width:4,height:4,close:()=>closes++})});
 const m=set.material(0),other=m.clone();
 assert.notEqual(m.id,other.id);
 assert.equal(m.map.image.data,m.normalMap.image.data);
 assert.equal(m.map.gammaSpace,true);assert.equal(m.normalMap.gammaSpace,false);
 assert.equal(m.metalnessMap,m.roughnessMap);assert.notEqual(m.roughnessMap,m.normalMap);
 const scroll=m.normalMap.clone();scroll.offset.x=.625;
 const uv={};scroll.syncUV(uv);
 assert.equal(uv.wrapU,Constants.TEXTURE_CLAMP_ADDRESSMODE);
 assert.equal(uv.wrapV,Constants.TEXTURE_MIRROR_ADDRESSMODE);
 assert.equal(uv.uOffset,.625);assert.equal(m.normalMap.offset.x,0);
 assert.equal(uv.coordinatesIndex,1);scroll.dispose();other.dispose();
 assert.equal(closes,0);set.dispose();set.dispose();assert.equal(closes,1);
 assert.throws(()=>set.material(0),/released/);
});

test('failed image decoding releases completed siblings',async()=>{
 let closes=0;
 await assert.rejects(loadGltfMaterials({json:{images:[{},{fail:true}]},imageDecoder:({image})=>{
  if(image.fail)throw Error('Decode rejected');
  return {close:()=>closes++};
 }}),/Decode rejected/);
 assert.equal(closes,1);
});

for(const [plane,prepare] of [[PA18,preparePa18],[P51,prepareP51]]){
 test(plane.name+' loads real geometry, prepares cabin panes and releases all transforms',async t=>{
  const scene=testScene(t),url=plane.modelUrl;
  const bytes=readFileSync(new URL('../public'+url,import.meta.url));
  let opened=0,closed=0;
  const imageDecoder=()=>{opened++;return {width:16,height:16,close:()=>closed++};};
  const asset=await loadFlightGLTF(scene,url,{bytes,imageDecoder});
  const finish=await prepare(asset.scene,{worldToAircraft:Matrix.Identity(),imageDecoder,instrumentGlass:new FlightMaterial({surface:'coated'})});
  assert.ok(finish.inner.length>0&&finish.outer.length>0);
  asset.scene.updateMatrixWorld(true);
  asset.scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
  finish.dispose();asset.dispose();asset.dispose();
  assert.equal(closed,opened);assert.equal(scene.transformNodes.length,0);
 });
}

test('cockpit authoring primitives keep finite right-handed streams and a closed cross section',()=>{
 const curve=centreline([Vector3.Zero(),new Vector3(.1,.04,0),new Vector3(.15,.2,.06)]);
 for(const data of [block(.03,.02,.01),pin(.003,.004,.02,16),turned([[0,0],[0,4],[5,4],[5,0]],32),
  roundedBlock(.03,.02,.01,2,.002),rolledPlate([[0,0],[.1,0],[.1,.2],[0,.2]],.004,.0012),roundTube(curve,28,.00315,16)]){
  assert.equal(data.positions.length,data.normals.length);
  assert(data.positions.every(Number.isFinite)&&data.normals.every(Number.isFinite));
  assert(data.indices.every(i=>i<data.positions.length/3));
  assert.equal(data.indices.length%3,0);
  let volume=0;
  for(let i=0;i<data.indices.length;i+=3){
   const [a,b,c]=[0,1,2].map(j=>Vector3.FromArray(data.positions,data.indices[i+j]*3));
   volume+=a.dot(b.cross(c))/6;
  }
  assert(volume>0);
 }
});
