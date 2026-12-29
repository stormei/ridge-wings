import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
const engine=new NullEngine(),assets=new Scene(engine);assets.useRightHandedSystem=true;
test.after(()=>engine.dispose());
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {createHabitat,STRIDE} from '../src/scenery/vegetation/habitat.js';

for(let pose=0;pose<3;pose++)test(`textured club member ${pose} is standing at human scale`,async()=>{
 const bytes=await fs.readFile(new URL(`../public/models/bjorli/club-member-${pose}.glb`,import.meta.url)),length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length));
 assert.ok(bytes.length<1500000);assert.ok(json.images.length>=4);assert.ok(json.meshes.every(m=>m.primitives.every(p=>p.attributes.TEXCOORD_0!==undefined)));assert.equal(json.skins?.length??0,0,'static pose needs no runtime skeleton');
 // Validate placement without decoding embedded images in the Node environment.
 json.materials=[];json.images=[];json.textures=[];for(const m of json.meshes)for(const p of m.primitives)delete p.material;
 const raw=Buffer.from(JSON.stringify(json)),text=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),bin=bytes.subarray(20+length),header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(20+text.length+bin.length,8);header.writeUInt32LE(text.length,12);header.writeUInt32LE(0x4e4f534a,16);
 const data=Buffer.concat([header,text,bin]);const gltf=await loadFlightGLTF(assets,'asset.glb',{bytes:new Uint8Array(data)});
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate();
 gltf.scene.traverse(mesh=>{
  if(!mesh.geometry)return;
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const v=Vector3.TransformCoordinates(Vector3.FromArray(p.array,i*3),mesh.node.getWorldMatrix());
   min.minimizeInPlace(v);max.maximizeInPlace(v);
  }
 });
 const size=max.subtract(min);
 gltf.dispose();
 assert.ok(Math.abs(min.y)<.01);assert.ok(Math.abs(size.y-1.78)<.01);assert.ok(size.x<1,'arms are posed, not in a T pose');
});
test('ground cover excludes the entire mapped strip and club pavement even on grassland',()=>{
 const {plant}=createHabitat({location:{icao:'ENLB',lat:62.235,elevationM:583},worldCover:()=>30,sampleHeight:()=>0,settings:{}});
 const row=new Float32Array(STRIDE),heading=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 for(let along=-425;along<=425;along+=5)for(const across of [-6,0,6]){
  const x=BJORLI_RUNWAY.centerX+along*Math.sin(heading)+across*Math.cos(heading);
  const z=BJORLI_RUNWAY.centerZ-along*Math.cos(heading)+across*Math.sin(heading);
  assert.equal(plant(row,0,x,z,42,0,true),1);
 }
 assert.equal(plant(row,0,230.8,233.1,42,0,true),1);
});
test('detailed Bjorli foliage remains finite and bounded',()=>{
 for(let i=0;i<5;i++){const g=plantGeometry(i);assert.ok(g.attributes.position.count<5000);assert.ok(g.boundingBox.max.y<1.2);assert.ok(g.boundingBox.min.y>-.1);g.dispose();}
});
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {flightStartConfig} from '../src/flight/flight-start.js';
test('runway alignment follows mapped endpoints, not rounded runway numbering',()=>{
 assert.ok(BJORLI_RUNWAY.headingDeg>122&&BJORLI_RUNWAY.headingDeg<123);
 assert.equal(flightStartConfig('bjorli').headingDeg,BJORLI_RUNWAY.headingDeg);
 const angle=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 for(const [x,z] of [[342.9,217.3],[-350.8,-219.8]])assert.ok(Math.abs((x-BJORLI_RUNWAY.centerX)*Math.cos(angle)+(z-BJORLI_RUNWAY.centerZ)*Math.sin(angle))<1e-8);
});
import {BJORLI_BUILDINGS} from '../src/scenery/bjorli/bjorli-airfield.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
test('photo-aligned buildings still replace their original mapped footprints',()=>{
 for(const b of BJORLI_BUILDINGS)assert.ok(BJORLI_VEGETATION_EXCLUSIONS.structures.some(s=>s[0]===b.mapX&&s[1]===b.mapZ));
});
test('packing mat stays above the concrete foundation',async()=>{
 const bytes=await fs.readFile(new URL('../public/models/bjorli/hangar.glb',import.meta.url)),j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 const matIndex=j.materials.findIndex(m=>m.name.includes('packing mat')),foundationIndex=j.materials.findIndex(m=>m.name.includes('Concrete foundation'));
 const mat=j.meshes[0].primitives.find(p=>p.material===matIndex),floor=j.meshes[0].primitives.find(p=>p.material===foundationIndex);
 assert.ok(j.accessors[mat.attributes.POSITION].min[1]>j.accessors[floor.attributes.POSITION].max[1]);
});
