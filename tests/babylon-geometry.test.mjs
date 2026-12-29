import {createForestBuffers} from '../src/rendering/babylon/forest.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { decodeVisibility, applyVisibility } from '../aircraft/as33-me/master-visibility.js';
import { createGeometryLibrary } from '../src/rendering/babylon/geometry.js';
import { createForestGroup, createForestBatches } from '../src/scenery/vegetation/forest-batches.js';
import { enableTerrainVisibility } from '../src/scenery/terrain/terrain-visibility.js';
import { createAirfieldLayer } from '../src/rendering/babylon/airfield.js';
import { createMaterialLibrary } from '../src/rendering/babylon/materials.js';
import { createLiftFlow } from '../src/atmosphere/lift-flow.js';

function fixture(t) {
  const engine = new NullEngine(), scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  t.after(() => engine.dispose());
  const { sync } = createGeometryLibrary(scene);
  return { scene, sync, mesh: new Mesh('test', scene) };
}

test('the AS 33 Me flight GLB retains every triangle, UV set, daylight sample and morph', async t => {
  const { scene, sync } = fixture(t);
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
  let daylight = 0, triangles = 0, morphs = 0, uvSets = 0;
  const point = new T.Vector3();
  model.scene.traverse(source => {
    if (!source.isMesh) return;
    scene.mePass.foreground.add(source);
    const mesh = new Mesh(source.name, scene);
    assert.ok(sync(mesh, source), source.name);
    const { attributes, index } = source.geometry;
    assert.equal(mesh.getTotalVertices(), attributes.position.count);
    assert.deepEqual(mesh.getIndices(), index.array);
    if (attributes.normal && !source.morphTargetInfluences && !source.isSkinnedMesh) {
      assert.equal(mesh.getVertexBuffer('normal').getBuffer(), mesh.getVertexBuffer('position').getBuffer());
      assert.deepEqual(mesh.getVerticesData('position'), attributes.position.array);
    }
    triangles += index.count / 3;
    if (attributes.meDaylight) {
      daylight++;
      const bent = mesh.getVerticesData('meBent');
      assert.equal(bent.length, attributes.position.count * 4);
      for (let i = 0; i < bent.length; i++) {
        assert.equal(bent[i], Math.fround(attributes.meBent.array[i] / 255));
      }
      const values = mesh.getVerticesData('meDaylight');
      for (let i = 0; i < values.length; i++) {
        assert.equal(values[i], Math.fround(attributes.meDaylight.array[i] / 65535));
      }
    }
    for (let i = 0; i < 4; i++) {
      const uv = attributes[i ? 'uv' + i : 'uv'];
      if (!uv) continue;
      assert.deepEqual(mesh.getVerticesData(i ? 'uv' + (i + 1) : 'uv'), uv.array);
      uvSets = Math.max(uvSets, i + 1);
    }
    if (source.morphTargetInfluences) {
      morphs++;
      source.morphTargetInfluences[0] = .45;
      sync(mesh, source);
      const positions = mesh.getVerticesData('position');
      for (let i = 0; i < attributes.position.count; i++) {
        source.getVertexPosition(i, point);
        assert.ok(point.distanceTo(new T.Vector3().fromArray(positions, i * 3)) < 1e-5, source.name);
      }
    }
  });
  assert.ok(triangles > 300000 && morphs > 0 && daylight > 0);
  assert.equal(daylight, surfaces);
  assert.equal(uvSets, 4);
});

test('right-handed triangles, normals, normalized colours, dynamic positions and geometry sharing', t => {
  const { scene, sync, mesh } = fixture(t);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
  g.setAttribute('color', new T.Uint8BufferAttribute([255,128,0, 0,255,0, 0,0,255], 3, true));
  const object = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true }));
  assert.ok(sync(mesh, object));
  assert.equal(mesh.sideOrientation, Material.CounterClockWiseSideOrientation);
  assert.deepEqual([...mesh.getIndices()], [0,1,2]);
  assert.equal(mesh.getVerticesData('normal')[2], 1);
  assert.deepEqual([...mesh.getVerticesData('color').slice(0,4)], [1, Math.fround(128/255), 0, 1]);
  const other = new Mesh('copy', scene);
  assert.ok(sync(other, object.clone()));
  assert.equal(other.geometry, mesh.geometry);
  const shared = mesh.geometry, buffer = mesh.getVertexBuffer('position');
  g.attributes.position.setZ(2, 12);
  g.attributes.position.needsUpdate = true;
  sync(mesh, object);
  assert.equal(mesh.getVertexBuffer('position'), buffer);
  assert.equal(other.getBoundingInfo().maximum.z, 12);
  object.geometry = new T.PlaneGeometry();
  assert.ok(sync(mesh, object));
  assert.notEqual(mesh.geometry, shared);
  assert.equal(shared.isDisposed(), false);
  other.dispose();
  assert.equal(shared.isDisposed(), true);
});

test('sprite interleaved position and UV data, and closing index for line strips', t => {
  const { mesh, sync } = fixture(t);
  assert.ok(sync(mesh, new T.Sprite()));
  assert.deepEqual([...mesh.getVerticesData('position')], [-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0]);
  assert.deepEqual([...mesh.getVerticesData('uv')], [0,0, 1,0, 1,1, 0,1]);
  const loop = new T.LineLoop(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(1,0,0),new T.Vector3(1,1,0)]));
  assert.ok(sync(mesh, loop));
  assert.deepEqual([...mesh.getIndices()], [0,1,2,0]);
});

test('gaiter motion skins local positions and keeps translation out of normals', t => {
  const { mesh, sync } = fixture(t);
  const g = new T.PlaneGeometry(), bone = new T.Bone();
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(16), 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(Array(4).fill([1,0,0,0]).flat(), 4));
  const object = new T.SkinnedMesh(g, new T.MeshStandardMaterial());
  object.add(bone);
  object.bind(new T.Skeleton([bone]));
  object.updateMatrixWorld();
  assert.ok(sync(mesh, object));
  bone.position.set(3,4,5);
  object.updateMatrixWorld();
  assert.ok(sync(mesh, object));
  assert.deepEqual([...mesh.getVerticesData('position').slice(0,3)], [2.5,4.5,5]);
  assert.deepEqual([...mesh.getVerticesData('normal').slice(0,3)], [0,0,1]);
  assert.equal(g.attributes.position.getX(0), -.5);
});

test('material groups intersect the draw range and skip hidden slots', t => {
  const { mesh, sync } = fixture(t);
  const object = new T.Mesh(new T.BoxGeometry(), Array.from({ length: 6 }, () => new T.MeshStandardMaterial()));
  object.geometry.setDrawRange(3, 15);
  object.material[1].visible = false;
  assert.ok(sync(mesh, object));
  assert.deepEqual(mesh.subMeshes.map(s => [s.materialIndex, s.indexStart, s.indexCount]), [[0,3,3],[2,12,6]]);
  object.geometry.setDrawRange(0, 0);
  assert.equal(sync(mesh, object), false);
  object.geometry.setDrawRange(0, 36);
  object.material = object.material[0];
  assert.ok(sync(mesh, object));
  assert.equal(mesh.subMeshes.length, 1);
  assert.equal(mesh.subMeshes[0].indexCount, 36);
});

test('Bjorli terrain compaction retains the CPU grid and changes draw counts in place', t => {
  const { mesh, sync } = fixture(t);
  const n = 128;
  const ground = new T.Mesh(new T.PlaneGeometry(n,n,n,n).rotateX(-Math.PI / 2));
  // The simulator's row packer recognizes the (a,c,b), (b,c,d) ordering.
  const indices = [];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const a = z * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
    indices.push(a,c,b,b,c,d);
  }
  ground.geometry.setIndex(indices);
  const camera = new T.OrthographicCamera(-100,100,100,-100,1,500);
  camera.position.set(0,130,0);
  camera.up.set(0,0,-1);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  enableTerrainVisibility(ground,n,camera);
  const g = ground.geometry, full = g.index.array;
  function draw() {
    ground.onBeforeRender(null,null,camera,g,ground.material);
    assert.ok(sync(mesh, ground));
    assert.equal(mesh.subMeshes[0].indexCount, g.drawRange.count);
    assert.equal(g.index.updateRanges.length, 0);
    ground.onAfterRender();
    assert.equal(g.index.array, full);
    return mesh.subMeshes[0].indexCount;
  }
  // A nested ring can be completely clipped for longer than the
  // renderer retirement interval, even while its parent remains visible.
  ground.material.userData.clipMin = new T.Vector2(-100,-100);
  ground.material.userData.clipMax = new T.Vector2(100,100);
  for (let i=0;i<200;i++) {
    ground.onBeforeRender(null,null,camera,g,ground.material);
    assert.equal(g.drawRange.count,0);
    assert.equal(sync(mesh,ground),false);
    ground.onAfterRender();
  }
  assert.equal(mesh.geometry,null);
  delete ground.material.userData.clipMin;
  delete ground.material.userData.clipMax;
  assert.equal(draw(), full.length);
  const buffer = mesh.geometry.getIndexBuffer();
  ground.onBeforeRender(null,null,{isCubeCamera:true},g,ground.material);
  assert.equal(g.drawRange.start,full.length);
  assert.equal(g.drawRange.count,full.length);
  assert.ok(sync(mesh,ground));
  ground.onAfterRender();
  camera.position.x=500;
  camera.updateMatrixWorld();
  ground.onBeforeRender(null,null,camera,g,ground.material);
  assert.equal(sync(mesh,ground),false);
  ground.onAfterRender();
  assert.equal(mesh.geometry.getIndexBuffer(),buffer);
  camera.position.x=0;
  camera.updateMatrixWorld();
  assert.equal(draw(),full.length);
  assert.equal(mesh.subMeshes[0].indexStart,0);
  ground.material.userData.clipMin = new T.Vector2(-50,-50);
  ground.material.userData.clipMax = new T.Vector2(50,50);
  assert.ok(draw() < full.length);
  assert.equal(mesh.geometry.getIndexBuffer(), buffer);
});

test('thin instances use local transforms, opaque RGB tint and the live traffic count', t => {
  const { mesh, sync } = fixture(t);
  const cars = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 3);
  cars.setMatrixAt(0, new T.Matrix4().makeTranslation(5,8,9));
  cars.setColorAt(0, new T.Color(.25,.5,.75));
  cars.count = 1;
  assert.ok(sync(mesh, cars));
  assert.equal(mesh.thinInstanceCount, 1);
  assert.deepEqual([...mesh.getVertexBuffer('world3').getFloatData(1)], [5,8,9,1]);
  assert.deepEqual([...mesh.getVertexBuffer('instanceColor').getFloatData(1)], [.25,.5,.75,1]);
  cars.count = 2;
  cars.setMatrixAt(1, new T.Matrix4().makeTranslation(16,0,0));
  cars.instanceMatrix.needsUpdate = true;
  assert.ok(sync(mesh, cars));
  assert.equal(mesh.thinInstanceCount, 2);
  assert.ok(mesh.getBoundingInfo().maximum.x >= 16);
  cars.count = 0;
  assert.equal(sync(mesh, cars), false);
});

test('forest pages preserve the packed shader parameters and append only new placements', t => {
  const { mesh, scene } = fixture(t);
  const sync = createForestBuffers(scene);
  const root = createForestGroup();
  const pool = createForestBatches(root, Array.from({ length:5 }, () => ({userData:{}})));
  t.after(() => pool.dispose());
  const stats = { batches:0, treeTriangles:0 }, bank = pool.turn;
  const row = new Float32Array([1,2,3,14, 4,.5,1,.75, .25,.125,1,.5]);
  bank.begin();
  bank.add(1, row, 0, 2, 7);
  bank.display(true, stats);
  const [source] = root.children;
  const upload = t.mock.method(mesh, 'thinInstanceSetBuffer');
  assert.ok(sync(mesh, source));
  const packed = source.geometry.attributes.baseHeight.data;
  assert.equal(packed.stride, 16);
  assert.equal(upload.mock.calls[0].arguments[1], packed.array);
  assert.equal(mesh.thinInstanceCount, 1);
  assert.ok(mesh.isVerticesDataPresent('part'));
  assert.deepEqual(mesh.thinInstanceGetWorldMatrices()[0].asArray(), new Float32Array([...row,7,0,0,0]));
  const update = t.mock.method(mesh, 'thinInstancePartialBufferUpdate');
  row[0] = 11;
  bank.add(1, row, 0);
  bank.display(true, stats);
  assert.ok(sync(mesh, source));
  assert.equal(mesh.thinInstanceCount, 2);
  assert.deepEqual(update.mock.calls[0].arguments, ['matrix',1,1]);
  assert.equal(packed.updateRanges.length, 0);
  bank.refreshContact({x:11,z:3}, () => 16, 1);
  assert.ok(sync(mesh, source));
  assert.equal(packed.array[17],16);
  assert.equal(packed.array[1],2);
  assert.deepEqual(update.mock.calls[1].arguments, ['matrix',1,1]);
  assert.equal(upload.mock.calls.length,1);
});

test('lift streaks pack signed endpoints, width, tint and progress', t => {
  const { scene } = fixture(t);
  const owner = new T.Scene();
  const materials = createMaterialLibrary(scene);
  const layer = createAirfieldLayer({scene,materials});
  const flow = createLiftFlow(owner, { clientWidth:1280, clientHeight:720 });
  t.after(() => {flow.dispose();layer.dispose();materials.dispose();});
  const input = { active:true, focus:{ x:0,y:600,z:0 }, height:()=>0, getSources:()=>[], sample:()=>({east:3,north:5,up:-2}) };
  for (let i = 0; i < 10; i++) flow.update({ ...input, time:i/30 });
  layer.submit(owner,{layers:{mask:1}});
  const {mesh}=layer.entries.get(owner.airfieldParts[0]);
  assert.equal(mesh.thinInstanceCount, flow.visibleCount);
  const { start, end, widthScale, tint, trailProgress } = flow.streakGeometry.attributes;
  const row = mesh.thinInstanceGetWorldMatrices()[0].asArray();
  assert.deepEqual([...row], [...start.array.slice(0,3), widthScale.getX(0), ...end.array.slice(0,3), 0,
    ...tint.array.slice(0,4), ...trailProgress.array.slice(0,2), 0, 0]);
});

test('a changed attribute detaches from the Me vertex stream without overwriting its neighbours',t=>{
 const {scene,sync,mesh}=fixture(t);
 const g=new T.PlaneGeometry(),object=new T.Mesh(g,new T.MeshStandardMaterial());
 scene.mePass={foreground:new WeakSet([object])};
 sync(mesh,object);
 const original=mesh.getVertexBuffer('position').getBuffer();
 assert.equal(mesh.getVertexBuffer('normal').getBuffer(),original);
 assert.equal(mesh.getVertexBuffer('uv').getBuffer(),original);
 g.attributes.position.setZ(0,5);
 g.attributes.position.needsUpdate=true;
 sync(mesh,object);
 assert.notEqual(mesh.getVertexBuffer('position').getBuffer(),original);
 assert.deepEqual(mesh.getVerticesData('position'),g.attributes.position.array);
 assert.deepEqual(mesh.getVerticesData('normal'),g.attributes.normal.array);
 assert.deepEqual(mesh.getVerticesData('uv'),g.attributes.uv.array);
 assert.equal(mesh.getBoundingInfo().maximum.z,5);
});
