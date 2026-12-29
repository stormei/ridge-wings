import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { decodeVisibility, applyVisibility } from '../aircraft/as33-me/master-visibility.js';
import { createGeometryLibrary } from '../src/rendering/babylon/geometry.js';
import {readMeDeck,createDeck} from '../src/rendering/babylon/me-deck.js';
import {createMeBatches} from '../aircraft/as33-me/master-batches.js';

test('native deck keeps the M76 buffers and bypasses the render bridge', async t => {
  const engine=new NullEngine(),scene=new Scene(engine),{sync}=createGeometryLibrary(scene);t.after(()=>engine.dispose());
  // Use the flight loader and original binary data. Skip image decoding in Node.
  const loader = new GLTFLoader().register(parser => ({
    name: 'geometry_test',
    beforeRoot() { parser.json.materials = parser.json.materials.map(({ name }) => ({ name })); },
  }));
  const read = name => readFileSync(new URL('../aircraft/as33-me/' + name, import.meta.url));
  const glb = read('AS33-Me-electric-v1.glb');
  const model = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  const light = decodeVisibility(gunzipSync(read('master-visibility.bin')));
  t.after(() => light.map.dispose());
  const { surfaces } = applyVisibility(model.scene, light);
  scene.mePass = {foreground: new WeakSet()};
  assert.ok(surfaces>0);
  const data=await readMeDeck(model),native=createDeck(scene,data);
  assert.deepEqual(native.stats,{parts:71,vertices:4388,triangles:5366});
  const fields=new Set();
  const animated=['R2_Airspeed_hand','R2_Variometer_hand','R2_LX9070_mode_wheel'];
  for(const name of animated){
    const part=model.scene.getObjectByName(name);
    assert.ok(part&&!native.parts.has(part));
  }
  for(const [source,{mesh}] of native.parts){
    scene.mePass.foreground.add(source);
    const reference=new Mesh('M76',scene);
    assert.ok(sync(reference,source));
    assert.deepEqual(mesh.getIndices(),reference.getIndices());
    assert.deepEqual(mesh.getVerticesDataKinds().sort(),reference.getVerticesDataKinds().sort());
    for(const kind of reference.getVerticesDataKinds()){
      fields.add(kind);
      assert.deepEqual(mesh.getVerticesData(kind),reference.getVerticesData(kind),source.name+' '+kind);
      assert.equal(mesh.getVertexBuffer(kind).getBuffer(),mesh.getVertexBuffer('position').getBuffer());
    }
    assert.equal(mesh.sideOrientation,reference.sideOrientation);
    assert.equal(mesh.useVertexColors,reference.useVertexColors);
    assert.equal(mesh.hasVertexAlpha,reference.hasVertexAlpha);
  }
  for(const kind of ['position','normal','color','uv','meDaylight','meBent'])assert.ok(fields.has(kind),kind);
  const normal=[],mixed=[],direct=[];
  model.scene.traverseVisible(o=>normal.push(o.id));
  native.traverse(model.scene,o=>{
    assert.ok(!native.parts.has(o));
    mixed.push(o.id);
  },(o,e)=>{mixed.push(o.id);direct.push(o);e.mesh.isVisible=true;});
  assert.deepEqual(mixed,normal);
  assert.equal(direct.length,native.parts.size);
  // M76 can hide compatible originals behind a merged proxy. Native
  // parts and the legacy render path must agree on the exact order.
  const batches=createMeBatches(model.scene);
  batches.draw(()=>{
    const expected=[],actual=[];
    model.scene.traverseVisible(o=>expected.push(o.id));
    native.traverse(model.scene,o=>actual.push(o.id),o=>actual.push(o.id));
    assert.deepEqual(actual,expected);
  });
  batches.dispose();
  data.deck.visible=false;
  native.traverse(model.scene,()=>{},()=>assert.fail('hidden deck drawn'));
  const meshes=[...native.parts.values()].map(e=>e.mesh);
  assert.ok(meshes.every(m=>!m.isVisible));
  native.dispose();
  assert.ok(meshes.every(m=>m.isDisposed()));
});

test('unrecognized aircraft and revisions stay on the original renderer',async()=>{
  const scene={getObjectByName:()=>({children:[]})};
  assert.equal(await readMeDeck({scene,parser:{json:{asset:{extras:{revision:16}}}}}),undefined);
  assert.equal(await readMeDeck({scene:{getObjectByName:()=>null}}),undefined);
});
