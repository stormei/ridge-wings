import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {readFileSync} from 'node:fs';
import {createAsk21AoPass} from '../src/aircraft/ask21/ask21-ao.js';

test('ASK21 AO uses dedicated UVs and separate maps without altering colour textures',()=>{
 const model=sample.branch(),shell=sample.imageMap(),panel=sample.imageMap(),colour=sample.imageMap();
 const meshes=[];
 for(const group of ['shell','panel','glass']){
  const geometry=sample.panel();geometry.setAttribute('uv1',geometry.clone().attributes.uv);
  const mesh=sample.part(geometry,sample.surface({map:colour}));mesh.userData.ask21AoGroup=group;model.attach(mesh);meshes.push(mesh);
 }
 const pass=createAsk21AoPass(model,{shell,panel});assert.equal(pass.count,2);pass.setEnabled(true);
 assert.equal(shell.channel,1);assert.equal(panel.channel,1);
 assert.equal(meshes[0].material.aoMap,shell);assert.equal(meshes[0].material.aoMapIntensity,.45);
 assert.equal(meshes[1].material.aoMap,panel);assert.equal(meshes[1].material.aoMapIntensity,.35);
 assert.equal(meshes[2].material.aoMap,null);
 for(const mesh of meshes)assert.equal(mesh.material.map,colour);
 // Finishing toggles replace materials: new clones must also get correct AO.
 meshes[0].material=sample.surface({map:colour});pass.setEnabled(true);assert.equal(meshes[0].material.aoMap,shell);
 pass.setEnabled(false);assert.equal(meshes[0].material.aoMap,null);assert.equal(meshes[1].material.aoMap,null);
 pass.dispose();pass.dispose();
});

test('missing UV1 and moving needle meshes are not assigned an occlusion atlas',()=>{
 const model=sample.branch(),mesh=sample.part(sample.panel(),sample.surface());
 mesh.userData.ask21AoGroup='panel';model.attach(mesh);
 const needle=sample.part(sample.panel(),sample.surface());
 needle.geometry.setAttribute('uv1',needle.geometry.clone().attributes.uv);model.attach(needle);
 const pass=createAsk21AoPass(model,{shell:sample.imageMap(),panel:sample.imageMap()});
 assert.equal(pass.count,0);pass.setEnabled(true);assert.equal(mesh.material.aoMap,null);assert.equal(needle.material.aoMap,null);pass.dispose();
});

test('shipped ASK21 atlases have dedicated UVs and exclude optical surfaces and needles',()=>{
 for(const [file,group,count] of [['ask21-flightgear','shell',39],['ask21-panel','panel',13]]){
  const bytes=readFileSync(new URL(`../public/models/sailplane/${file}.glb`,import.meta.url));
  const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const targets=gltf.nodes.filter(node=>node.extras?.ask21AoGroup===group);
  assert.equal(targets.length,count);
  for(const node of targets){
   assert.doesNotMatch(node.name,/glass|needle/i);
   for(const primitive of gltf.meshes[node.mesh].primitives){assert.ok(primitive.attributes.TEXCOORD_0!==undefined);assert.ok(primitive.attributes.TEXCOORD_1!==undefined);}
  }
 }
});
