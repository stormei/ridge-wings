import {CockpitTile} from '../src/aircraft/cockpit-tile.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {createCockpitFinishPass} from '../src/rendering/cockpit/cockpit-finish-pass.js';

test('ASK21 painted panel and padded rim have distinct physical finishes',()=>{
 const model=new THREE.Group(),map=new THREE.Texture(),originals=[];
 for(const name of ['ASK21_NATIVE_front_panelF1','ASK21_NATIVE_front_panelF2','interiorF']){
  const material=new THREE.MeshStandardMaterial({map});originals.push(material);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),material);mesh.name=name;model.add(mesh);
 }
 const pass=createCockpitFinishPass(model,{});pass.setEnabled(true);
 const [rim,panel,shell]=model.children.map(o=>o.material);
 assert.ok(rim.isMeshPhysicalMaterial);assert.ok(panel.isMeshPhysicalMaterial);assert.ok(!shell.isMeshPhysicalMaterial);
 assert.equal(rim.roughness,.8);assert.equal(panel.roughness,.7);assert.equal(rim.clearcoat,0);assert.equal(panel.clearcoat,.06);
 for(const m of [rim,panel]){
  assert.equal(m.map,map);assert.equal(m.emissive.getHex(),0);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};m.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vAskPanelLocal=position/);
  assert.match(shader.fragmentShader,/askFootprint/);assert.match(shader.fragmentShader,/askAtlasLuma/);
  assert.match(shader.fragmentShader,/askBroadResolved/);assert.match(shader.fragmentShader,/askEmboss/);
  assert.ok(shader.uniforms.uAskVinyl.value instanceof CockpitTile);
  assert.match(shader.fragmentShader,/askBasis\*/);
  assert.match(shader.fragmentShader,/dot\(askB,askB\)\),1e-20/);
  if(m===panel){assert.match(shader.fragmentShader,/askBasis\*\.55/);assert.match(shader.fragmentShader,/vAskPanelLocal.xy\/\.060/);}
  assert.doesNotMatch(shader.fragmentShader,/uniform float.*[Tt]ime/);
 }
 assert.notEqual(rim.customProgramCacheKey(),panel.customProgramCacheKey());
 pass.dispose();model.children.forEach((mesh,i)=>assert.equal(mesh.material,originals[i]));
});

test('close front shell is refined offline with native UVs and a bounded triangle count',()=>{
 const bytes=readFileSync(new URL('../public/models/sailplane/ask21-flightgear.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 const shell=gltf.nodes.find(n=>n.name==='interiorF');
 assert.equal(shell.extras.ask21FrontShellRefined,true);
 assert.ok(shell.extras.flightline_refined_triangles>shell.extras.flightline_source_triangles);
 assert.ok(shell.extras.flightline_refined_triangles<32000);
 for(const primitive of gltf.meshes[shell.mesh].primitives){
  assert.ok(primitive.attributes.NORMAL!==undefined);
  assert.ok(primitive.attributes.TEXCOORD_0!==undefined);
  assert.ok(primitive.attributes.TEXCOORD_1!==undefined);
 }
});

test('coaming edge refinement retains colour and AO UV channels',()=>{
 const bytes=readFileSync(new URL('../public/models/sailplane/ask21-panel.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 const rim=gltf.nodes.find(n=>n.extras?.sourceObject==='panelF1');
 assert.equal(rim.extras.ask21PaddingRefined,true);
 assert.equal(rim.extras.ask21PaddingVersion,3);assert.equal(rim.extras.ask21ConvexPadding,true);
 assert.ok(rim.extras.flightline_refined_triangles<45000);
 for(const primitive of gltf.meshes[rim.mesh].primitives){
  assert.ok(primitive.attributes.NORMAL!==undefined);assert.ok(primitive.attributes.TEXCOORD_0!==undefined);assert.ok(primitive.attributes.TEXCOORD_1!==undefined);
 }
 const bezels=gltf.nodes.filter(n=>n.extras?.ask21GaugeRefined);
 assert.ok(bezels.length>=5);
 for(const node of bezels)assert.ok(node.extras.flightline_refined_triangles>node.extras.flightline_source_triangles);
 const vario=gltf.nodes.find(n=>n.name==='ASK21_NATIVE_front_vario_mc-cready');
 assert.equal(vario.extras.ask21CircularBezel,true);
 const primitive=gltf.meshes[vario.mesh].primitives[0],a=gltf.accessors[primitive.attributes.POSITION],view=gltf.bufferViews[a.bufferView];
 const binOffset=28+bytes.readUInt32LE(12),offset=binOffset+(view.byteOffset||0)+(a.byteOffset||0);
 let outerCount=0;
 for(let i=0;i<a.count;i++){
  const x=bytes.readFloatLE(offset+i*12),y=bytes.readFloatLE(offset+i*12+4),r=Math.hypot(x,y);
  assert.ok(r<.04181);
  if(Math.abs(r-.0418)<.00001)outerCount++;
 }
 assert.ok(outerCount>100);assert.ok(primitive.attributes.TEXCOORD_0!==undefined);
});
