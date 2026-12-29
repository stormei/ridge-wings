import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BJORLI_BUILDINGS,BJORLI_FACILITIES,BjorliFacilities} from '../src/scenery/bjorli/bjorli-airfield.js';

test('out-of-range facilities defer parked model updates and catch up on first visible frame',()=>{
 const scene=new THREE.Scene(),group=new BjorliFacilities(),parked=new THREE.Group();
 scene.add(group);
 group.add(parked);
 scene.updateMatrixWorld();
 group.visible=false;
 scene.position.x=120;
 parked.position.y=7;
 const newAsset=new THREE.Group();
 group.add(newAsset);
 newAsset.position.z=26;
 scene.updateMatrixWorld(true);
 assert.deepEqual(parked.matrixWorld.elements.slice(12,15),[0,0,0]);
 assert.equal(newAsset.matrixWorld.elements[14],0);
 scene.matrixAutoUpdate=group.matrixAutoUpdate=false;
 group.visible=true;
 scene.updateMatrixWorld();
 assert.deepEqual(parked.matrixWorld.elements.slice(12,15),[120,7,0]);
 assert.deepEqual(newAsset.matrixWorld.elements.slice(12,15),[120,0,26]);
});
// Geometry validation does not need to decode embedded material images in Node.
function geometryGlb(bytes){
 const length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length));
 json.materials=[];json.images=[];json.textures=[];
 for(const mesh of json.meshes)for(const primitive of mesh.primitives)delete primitive.material;
 const raw=Buffer.from(JSON.stringify(json)),text=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),bin=bytes.subarray(20+length),header=Buffer.alloc(20);
 header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(20+text.length+bin.length,8);header.writeUInt32LE(text.length,12);header.writeUInt32LE(0x4e4f534a,16);
 return Buffer.concat([header,text,bin]);
}
test('Bjorli loads the club facilities without static aircraft',()=>{
 assert.deepEqual(BJORLI_FACILITIES.map(spec=>spec.asset),['hangar','clubhouse','community']);
});

for(const [name,width,depth] of [['hangar',27.7,14.8],['clubhouse',24.4,9.5]]){
 test(`${name} exports only its building, at metre scale and local origin`,async()=>{
  const bytes=await fs.readFile(new URL(`../public/models/bjorli/${name}.glb`,import.meta.url));
  const asset=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const siding=asset.materials.find(m=>m.name.startsWith('Weathered pale'));
  assert.ok(siding.pbrMetallicRoughness.baseColorTexture);
  for(const {attributes,material} of asset.meshes[0].primitives){
   const ao=asset.materials[material].occlusionTexture;
   assert.equal(ao.texCoord,1);
   assert.equal(asset.accessors[attributes.TEXCOORD_1].count,asset.accessors[attributes.POSITION].count);
   assert.equal(asset.images[asset.textures[ao.index].source].mimeType,'image/png');
  }
  const geometry=geometryGlb(bytes),gltf=await new GLTFLoader().parseAsync(geometry.buffer.slice(geometry.byteOffset,geometry.byteOffset+geometry.byteLength),'');
  assert.equal(gltf.scenes.length,1);assert.equal(gltf.scene.children.length,1);
  gltf.scene.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(gltf.scene),size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x>=width&&size.x<width+2,`width ${size.x}`);
  assert.ok(size.z>=depth&&size.z<depth+6,`depth ${size.z}`);
  assert.ok(Math.abs(bounds.min.y)<.02,`ground ${bounds.min.y}`);
  assert.ok(Math.abs((bounds.min.x+bounds.max.x)/2)<.1,'centered local origin');
 });
}
test('replacement footprints are outside the runway strip',()=>{
 const heading=120*Math.PI/180;
 for(const {x,z} of BJORLI_BUILDINGS)assert.ok(Math.abs(x*Math.cos(heading)+z*Math.sin(heading))>40);
});

import {airfieldPoint,bjorliApronTerrainHeight,isBjorliApronArea} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
test('graded apron meets the runway level and preserves distant terrain',()=>{
 const apron=airfieldPoint(0,35),outside=airfieldPoint(200,35),feather=airfieldPoint(47,35);
 assert.equal(bjorliApronTerrainHeight(apron.x,apron.z,3),0);
 assert.equal(bjorliApronTerrainHeight(outside.x,outside.z,3),3);
 assert.ok(Math.abs(bjorliApronTerrainHeight(feather.x,feather.z,3)-1.5)<1e-8);
 assert.equal(isBjorliApronArea(apron.x,apron.z),true);
 assert.equal(isBjorliApronArea(outside.x,outside.z),false);
});
test('ground crew exports at human scale with feet on the origin plane',async()=>{
 const bytes=await fs.readFile(new URL('../public/models/bjorli/ground-crew.glb',import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const box=new THREE.Box3().setFromObject(gltf.scene);
 assert.ok(box.max.y>1.7&&box.max.y<1.9);assert.ok(Math.abs(box.min.y)<.01);
});
import {isBjorliRunwayRoute} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
test('mapped runway ways cannot become road overlays or car routes',()=>{
 assert.equal(isBjorliRunwayRoute([342.9,217.3,181.9,115.9,18,0]),true);
 assert.equal(isBjorliRunwayRoute([181.9,115.9,-350.8,-219.8,18,0]),true);
 assert.equal(isBjorliRunwayRoute([0,-100,0,100,6,0]),false);
 assert.equal(isBjorliRunwayRoute([200,400,500,400,12,0]),false);
});

import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {apronRunwayEdge} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
import {apronSides} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {createClubParking} from '../src/scenery/bjorli/bjorli-parking.js';
import {createApronEdge} from '../src/scenery/bjorli/bjorli-apron-edge.js';

test('the flared apron joins the oblique runway without covering it',()=>{
 const {centerX,centerZ,headingDeg,widthM}=BJORLI_RUNWAY,a=headingDeg*Math.PI/180;
 const [left,right]=apronSides(66);
 assert.ok(left<apronSides(40)[0]);
 for(let x=left;x<=right;x++){
  const p=airfieldPoint(x,apronRunwayEdge(x));
  const across=(p.x-centerX)*Math.cos(a)+(p.z-centerZ)*Math.sin(a);
  assert.ok(Math.abs(across-widthM/2)<1e-6);
 }
});

test('clubhouse vehicles stay on the hardstand and clear of sailplanes',()=>{
 const cars=createClubParking(),edge=createApronEdge();
 assert.ok(edge.children[0].geometry.index.count>30000,"tufts cover both sides of the apron");
 const p=cars.geometry.attributes.position;
 for(let i=0;i<p.count;i++){
  const z=p.getZ(i),x=p.getX(i),[left,right]=apronSides(z);
  assert.ok(x>left&&x<right&&z>10&&z<21.5);
  assert.ok(p.getY(i)>=0);
 }
 for(const mesh of [cars,edge]){
  let triangles=0;
  mesh.traverse(o=>{triangles+=o.geometry.index.count/3;});
  assert.ok(triangles<35000);
  mesh.traverse(o=>{o.geometry.dispose();o.material.map?.dispose();o.material.dispose();});
 }
});
