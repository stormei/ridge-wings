import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,attachGround} from '../src/scenery/airfield/ground.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {facilityModel} from '../src/scenery/bjorli/facility-glb.js';
import {BJORLI_BUILDINGS,BJORLI_FACILITIES} from '../src/scenery/bjorli/bjorli-airfield.js';

test('out-of-range facilities defer parked model updates and catch up on first visible frame',()=>{
 const scene={matrixWorld:{elements:Matrix.Identity().m}};
 const layer=createAirfieldLayer({scene}),camera={layers:{mask:1}};
 const group=attachGround(scene,new GroundPart()),parked=new GroundPart();
 group.add(parked);
 layer.submit(scene,camera);
 group.visible=false;
 scene.matrixWorld.elements=Matrix.Translation(120,0,0).m;
 parked.position.y=7;
 const newAsset=new GroundPart();
 group.add(newAsset);
 newAsset.position.z=26;
 layer.submit(scene,camera);
 assert.deepEqual(parked.world.getTranslation().asArray(),[0,0,0]);
 assert.equal(newAsset.world.m[14],0);
 group.visible=true;
 layer.submit(scene,camera);
 assert.deepEqual(parked.world.getTranslation().asArray(),[120,7,0]);
 assert.deepEqual(newAsset.world.getTranslation().asArray(),[120,0,26]);
 group.dispose();
 layer.dispose();
});
const arrayBuffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
function bounds(root){
 const min={},max={},size={};
 for(const axis of ['x','y','z']){
  const boxes=root.children.map(part=>part.geometry.boundingBox);
  min[axis]=Math.min(...boxes.map(b=>b.min[axis]));
  max[axis]=Math.max(...boxes.map(b=>b.max[axis]));
  size[axis]=max[axis]-min[axis];
 }
 return {min,max,size};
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
  let decoded=0,closed=0;
  const root=await facilityModel(arrayBuffer(bytes),async blob=>{
   assert.equal(blob.type,'image/png');
   decoded++;
   return {width:1,height:1,close(){closed++;}};
  });
  assert.equal(root.children.length,asset.meshes[0].primitives.length);
  assert.equal(decoded,asset.images.length);
  const ao=root.children[0].material.aoMap;
  assert.equal(ao.channel,1);
  assert.equal(ao.srgb,false);
  assert.ok(root.children.some(part=>part.material.userData.roofSurface));
  for(const part of root.children){
   assert.equal(!!part.material.userData.roofSurface,part.material.name.startsWith('Standing seam graphite zinc'));
   assert.equal(part.material.aoMap,ao);
   if(part.material.map)assert.equal(part.material.map.srgb,true);
   assert.equal(part.geometry.attributes.uv2.count,part.geometry.attributes.position.count);
   assert.ok(part.castShadow&&part.receiveShadow);
  }
  const {size,min,max}=bounds(root);
  root.dispose();
  assert.equal(closed,decoded);
  assert.ok(size.x>=width&&size.x<width+2,`width ${size.x}`);
  assert.ok(size.z>=depth&&size.z<depth+6,`depth ${size.z}`);
  assert.ok(Math.abs(min.y)<.02,`ground ${min.y}`);
  assert.ok(Math.abs((min.x+max.x)/2)<.1,'centered local origin');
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
 const root=await facilityModel(arrayBuffer(bytes));
 const box=bounds(root);
 root.dispose();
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

test('facility triangles, UVs and normals match the packed glTF streams exactly',async()=>{
 for(const {asset:name} of BJORLI_FACILITIES){
  const bytes=await fs.readFile(new URL(`../public/models/bjorli/${name}.glb`,import.meta.url));
  const length=bytes.readUInt32LE(12),source=JSON.parse(bytes.subarray(20,20+length));
  const model=await facilityModel(arrayBuffer(bytes),async()=>({width:1,height:1,close(){}}));
  const primitives=source.meshes[0].primitives;
  assert.equal(model.children.length,primitives.length);
  for(const [i,part] of model.children.entries()){
   const p=primitives[i],g=part.geometry,m=source.materials[p.material];
   assert.equal(part.material.name,m.name);
   assert.equal(part.material.roughness,m.pbrMetallicRoughness.roughnessFactor);
   assert.equal(part.material.metalness,m.pbrMetallicRoughness.metallicFactor);
   for(const [id,attribute] of [[p.indices,g.index],[p.attributes.POSITION,g.attributes.position],
    [p.attributes.NORMAL,g.attributes.normal],[p.attributes.TEXCOORD_0,g.attributes.uv],[p.attributes.TEXCOORD_1,g.attributes.uv2]]){
    if(id==null){assert.equal(attribute,undefined);continue;}
    const a=source.accessors[id],v=source.bufferViews[a.bufferView];
    const start=28+length+(v.byteOffset??0)+(a.byteOffset??0);
    assert.equal(attribute.count,a.count);
    const actual=Buffer.from(attribute.array.buffer,attribute.array.byteOffset,attribute.array.byteLength);
    assert.ok(bytes.subarray(start,start+actual.length).equals(actual),name+' stream '+id);
   }
  }
  model.dispose();
 }
});

test('facility image failure closes completed decodes',async()=>{
 const bytes=await fs.readFile(new URL('../public/models/bjorli/hangar.glb',import.meta.url));
 let attempts=0,closed=0;
 await assert.rejects(facilityModel(arrayBuffer(bytes),async()=>{
  if(++attempts===2)throw Error('failed decode');
  return {width:1,height:1,close(){closed++;}};
 }),/failed decode/);
 assert.ok(attempts>2);
 assert.equal(closed,attempts-1);
});
