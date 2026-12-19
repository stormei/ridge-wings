import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function read(model){
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-'+model+'.glb',import.meta.url));
 const length=bytes.readUInt32LE(12);
 return {doc:JSON.parse(bytes.subarray(20,20+length)),bin:bytes.subarray(28+length)};
}

test('Me exterior finish keeps the baked airfoil UV, lacquer, wear and contact data separate',()=>{
 const {doc,bin}=read('electric-v1');
 const panels=doc.materials.filter(m=>m.extras?.exteriorFinish==='panel');
 assert.equal(panels.length,2);
 for(const m of panels){
  const coat=m.extensions.KHR_materials_clearcoat;
  assert.equal(coat.clearcoatFactor,.82);
  assert.equal(coat.clearcoatRoughnessFactor,.076);
  assert.equal(coat.clearcoatRoughnessTexture.texCoord,1);
  const film=doc.images[doc.textures[coat.clearcoatRoughnessTexture.index].source];
  assert.equal(film.name,'Me | polish roughness');
  const offset=doc.bufferViews[film.bufferView].byteOffset;
  assert.equal(bin.readUInt32BE(offset+16),512);
  assert.equal(bin.readUInt32BE(offset+20),512);
  assert.equal(coat.clearcoatNormalTexture.scale,.18);
  assert.equal(coat.clearcoatNormalTexture.texCoord,1);
  assert.equal(m.occlusionTexture.texCoord??0,0);
  const image=doc.images[doc.textures[coat.clearcoatNormalTexture.index].source];
  const start=doc.bufferViews[image.bufferView].byteOffset;
  assert.equal(bin.readUInt32BE(start+16),1024);
  assert.equal(bin.readUInt32BE(start+20),1024);
 }
 const shell=doc.materials.find(m=>m.extras?.exteriorFinish==='shell');
 assert.equal(shell.extensions.KHR_materials_clearcoat.clearcoatRoughnessFactor,.064);
 const canopy=doc.materials.find(m=>m.name==='Me | optical acrylic | formed');
 assert.equal(canopy.pbrMetallicRoughness.roughnessFactor,.028);
 assert.equal(canopy.extensions.KHR_materials_transmission.transmissionFactor,1);
 let contacts=0,edges=0,wear=0,deep=false,open=false;
 for(const m of doc.meshes)for(const p of m.primitives){
  const material=doc.materials[p.material];
  if(!material.extras?.exteriorFinish)continue;
  const a=p.attributes;
  const color=doc.accessors[a.COLOR_0];
  assert.equal(color.count,doc.accessors[a.POSITION].count);
  const values=new Float32Array(bin.buffer,bin.byteOffset+doc.bufferViews[color.bufferView].byteOffset,color.count*3);
  assert.ok(values.every(v=>v>=.64-1e-6&&v<=1));
  assert.ok(values.every((v,i)=>v===values[i-i%3]),'contacts stay neutral');
  deep||=values.some(v=>v<.70);
  open||=values.some(v=>v===1);
  if(values.some(v=>v<.98))contacts++;
  if(a._WEAR!==undefined)wear++;
  if(!material.name.endsWith(' | leading edge'))continue;
  assert.equal(material.pbrMetallicRoughness.baseColorTexture.texCoord,2);
  assert.equal(doc.accessors[a.TEXCOORD_2].count,color.count);
  edges++;
 }
 assert.equal(edges,4);
 assert.ok(contacts>=10&&deep&&open);
 assert.ok(wear>=3);
});

test('exterior pilot has a separate low-cost mesh, with the crown below the canopy',()=>{
 const {doc}=read('exterior-pilot');
 const parts=doc.meshes.flatMap(m=>m.primitives);
 const triangles=parts.reduce((sum,p)=>sum+doc.accessors[p.indices].count/3,0);
 assert.ok(triangles>1000&&triangles<32000,triangles);
 const top=Math.max(...parts.map(p=>doc.accessors[p.attributes.POSITION].max[1]));
 assert.ok(top>.90&&top<.96,top);
});

test('the flight loader enables residue only on used wings and keeps the lacquer in both finishes',async t=>{
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {prepareAS33}=await import('../aircraft/as33/flight.js');
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async()=>({width:32,height:32});
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 t.after(()=>{delete globalThis.document;delete globalThis.createImageBitmap;delete globalThis.self;delete globalThis.location;});
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url));
 for(const search of ['', '?finish=pristine','?finish=used']){
  const finish=search==='?finish=used'?'used':'pristine';
  globalThis.location={search};
  const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const visual=prepareAS33(asset,{maxAnisotropy:16});
  try{
   assert.equal(visual.finish.exteriorFinish,finish);
   let panels=0,tyres=0;
   visual.model.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(m.name.endsWith(' | leading edge')){
     assert.equal(m.map?.channel,finish==='used'?2:undefined);
     assert.equal(m.clearcoatNormalMap.channel,1);
     assert.equal(m.clearcoatNormalMap.anisotropy,12);
     assert.equal(m.clearcoatNormalScale.x,.18);
     assert.equal(m.clearcoatRoughnessMap.channel,1);
     assert.equal(m.clearcoatRoughnessMap.anisotropy,12);
     assert.equal(m.roughnessMap.channel,0);
     panels++;
    }
    if(m.userData.exteriorFinish==='tyre'){
     assert.equal(o.geometry.attributes.color.array.some(v=>v>1),finish==='used');
     tyres++;
    }
   });
   assert.equal(panels,4);
   assert.ok(tyres>0);
  }finally{visual.dispose();}
 }
});
