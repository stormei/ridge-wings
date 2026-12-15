import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../aircraft/as33-me/',import.meta.url);
const bytes=readFileSync(new URL('AS33-Me-interior-quality.glb',root));
const length=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+length));
const report=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root)));
const materialFor=node=>gltf.materials[gltf.meshes[node.mesh].primitives[0].material];

test('quilted sidewalls export colour, roughness and normal maps without fixed shadows from moving controls',()=>{
 const panels=gltf.nodes.filter(n=>/fitted console liner/.test(n.extras?.as33ReplaceName??''));
 assert.equal(panels.length,4);
 for(const node of panels){
  const material=materialFor(node);
  assert.equal(material.occlusionTexture,undefined,'moving controls must not leave baked silhouettes on the wall');
  if(node.extras.as33MaterialSlot!==1)continue;
  assert.match(material.name,/quilted graphite leather/);
  assert.ok(material.pbrMetallicRoughness.baseColorTexture);
  assert.ok(material.pbrMetallicRoughness.metallicRoughnessTexture);
  assert.ok(material.normalTexture);
  const image=gltf.images[gltf.textures[material.normalTexture.index].source];
  const view=gltf.bufferViews[image.bufferView],offset=28+length+(view.byteOffset??0);
  assert.equal(bytes.readUInt32BE(offset+16),2048);
  assert.equal(bytes.readUInt32BE(offset+20),512);
 }
 assert.ok(report.photographicFinish.quiltMaximumDisplacementM<=.001,'quilt padding must not displace the control mounting lands');
});

test('seat contact shading uses a separate UV channel and short contact radius',()=>{
 for(const name of ['Seat cushion','Reclined seat back','Adjustable headrest']){
  const nodes=gltf.nodes.filter(n=>n.extras?.as33ReplaceName===name);
  assert.ok(nodes.length);
  for(const node of nodes){
   const primitive=gltf.meshes[node.mesh].primitives[0],material=materialFor(node);
   assert.equal(material.occlusionTexture.texCoord,1);
   assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_0));
   assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_1));
  }
  assert.ok(report.photographicFinish.contactMaps[name].surfaceSamples>20000);
 }
 assert.ok(report.photographicFinish.contactRadiusM<=.04,'local occlusion must not paint distant hardware shadows onto the seat');
 const hdr=readFileSync(new URL('lighting/lythwood_field_1k.hdr',root));
 assert.match(hdr.subarray(0,100).toString(),/RADIANCE/);
 assert.ok(hdr.length>1000000);
});
