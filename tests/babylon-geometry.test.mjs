import {createForestBuffers} from '../src/rendering/babylon/forest.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import {part,branch,surface,box,panel,grid,ortho,FlightGeometry,FlightStream,Matrix} from './fixtures/render-source.mjs';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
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
  const read = name => readFileSync(new URL('../aircraft/as33-me/' + name, import.meta.url));
  const glb = read('AS33-Me-electric-v1.glb');
  const model=await loadFlightGLTF(scene,'AS33-Me-electric-v1.glb',{bytes:glb,imageDecoder:()=>({width:1,height:1})});
  t.after(()=>model.dispose());
  const light = decodeVisibility(gunzipSync(read('master-visibility.bin')));
  t.after(() => light.map.dispose());
  const { surfaces } = applyVisibility(model.scene, light);
  scene.mePass = {foreground: new WeakSet()};
  let daylight = 0, triangles = 0, morphs = 0, uvSets = 0;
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
      assert.ok(source.geometry.morphTargetsRelative);
      const delta=source.geometry.morphAttributes.position??[];
      for (let i = 0; i < attributes.position.count; i++) {
        for(let k=0;k<3;k++){
          const expected=delta.reduce((v,d,j)=>v+d.getComponent(i,k)*source.morphTargetInfluences[j],attributes.position.getComponent(i,k));
          assert.ok(Math.abs(expected-positions[i*3+k])<1e-5,source.name);
        }
      }
    }
  });
  assert.ok(triangles > 300000 && morphs > 0 && daylight > 0);
  assert.equal(daylight, surfaces);
  assert.equal(uvSets, 4);
});

test('right-handed triangles, normals, normalized colours, dynamic positions and geometry sharing', t => {
  const { scene, sync, mesh } = fixture(t);
  const g = new FlightGeometry({},null);
  g.setAttribute('position', new FlightStream(new Float32Array([0,0,0, 1,0,0, 0,1,0]), 3));
  g.setAttribute('color', new FlightStream(new Uint8Array([255,128,0, 0,255,0, 0,0,255]), 3, true));
  const object = part(g, surface({ vertexColors: true }));
  assert.ok(sync(mesh, object));
  assert.equal(mesh.sideOrientation, Material.CounterClockWiseSideOrientation);
  assert.deepEqual([...mesh.getIndices()], [0,1,2]);
  assert.equal(mesh.getVerticesData('normal')[2], 1);
  assert.deepEqual([...mesh.getVerticesData('color').slice(0,4)], [1, Math.fround(128/255), 0, 1]);
  const other = new Mesh('copy', scene);
  assert.ok(sync(other, part(g,object.material)));
  assert.equal(other.geometry, mesh.geometry);
  const shared = mesh.geometry, buffer = mesh.getVertexBuffer('position');
  g.attributes.position.setZ(2, 12);
  g.attributes.position.needsUpdate = true;
  sync(mesh, object);
  assert.equal(mesh.getVertexBuffer('position'), buffer);
  assert.equal(other.getBoundingInfo().maximum.z, 12);
  object.geometry = panel();
  assert.ok(sync(mesh, object));
  assert.notEqual(mesh.geometry, shared);
  assert.equal(shared.isDisposed(), false);
  other.dispose();
  assert.equal(shared.isDisposed(), true);
});

test('sprite interleaved position and UV data, and closing index for line strips', t => {
  const { mesh, sync } = fixture(t);
  const array=new Float32Array([-.5,-.5,0,0,0, .5,-.5,0,1,0, .5,.5,0,1,1, -.5,.5,0,0,1]);
  const stream=(itemSize,offset)=>({array,count:4,itemSize,offset,isInterleavedBufferAttribute:true,data:{stride:5,version:0}});
  const sprite=part(new FlightGeometry({position:stream(3,0),uv:stream(2,3)},new FlightStream(new Uint16Array([0,1,2,0,2,3]),1)));
  sprite.isSprite=true;
  assert.ok(sync(mesh,sprite));
  assert.deepEqual([...mesh.getVerticesData('position')], [-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0]);
  assert.deepEqual([...mesh.getVerticesData('uv')], [0,0, 1,0, 1,1, 0,1]);
  const position=new FlightStream(new Float32Array([0,0,0, 1,0,0, 1,1,0]),3);
  const loop=part(new FlightGeometry({position},null));
  loop.isLineLoop=true;
  assert.ok(sync(mesh, loop));
  assert.deepEqual([...mesh.getIndices()], [0,1,2,0]);
});

test('gaiter motion skins local positions and keeps translation out of normals', t => {
  const { mesh, sync } = fixture(t);
  const g=panel(),bone=branch();
  // Pin a non-origin vertex independently of the plane builder's ordering.
  g.attributes.position.setXYZ(0,-.5,.5,0);
  g.attributes.normal.setXYZ(0,0,0,1);
  g.setAttribute('skinIndex', new FlightStream(new Uint16Array(16), 4));
  g.setAttribute('skinWeight', new FlightStream(new Float32Array(Array(4).fill([1,0,0,0]).flat()), 4));
  const object = part(g, surface());
  object.attach(bone);
  object.bindSkin({bones:[bone],boneInverses:[{elements:Matrix.Identity().m}]});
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
  const object = part(box(), Array.from({ length: 6 }, () => surface()));
  object.geometry.groups=object.material.map((_,i)=>({start:i*6,count:6,materialIndex:i}));
  object.geometry.drawRange={start:3,count:15};
  object.material[1].visible = false;
  assert.ok(sync(mesh, object));
  assert.deepEqual(mesh.subMeshes.map(s => [s.materialIndex, s.indexStart, s.indexCount]), [[0,3,3],[2,12,6]]);
  object.geometry.drawRange={start:0,count:0};
  assert.equal(sync(mesh, object), false);
  object.geometry.drawRange={start:0,count:36};
  object.material = object.material[0];
  assert.ok(sync(mesh, object));
  assert.equal(mesh.subMeshes.length, 1);
  assert.equal(mesh.subMeshes[0].indexCount, 36);
});

test('Bjorli terrain compaction retains the CPU grid and changes draw counts in place', t => {
  const { mesh, sync } = fixture(t);
  const n = 128;
  const {position,uv}=grid(n,n).attributes;
  // The simulator's row packer recognizes the (a,c,b), (b,c,d) ordering.
  const indices = [];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const a = z * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
    indices.push(a,c,b,b,c,d);
  }
  const ground=part(terrainSurface(position.array,new Float32Array(position.count*4),
    new Float32Array(position.count),uv.array,indices));
  ground.geometry.morphAttributes={};
  const camera = ortho(-100,100,100,-100,1,500);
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
  ground.material.userData.clipMin = new Vector2(-100,-100);
  ground.material.userData.clipMax = new Vector2(100,100);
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
  ground.material.userData.clipMin = new Vector2(-50,-50);
  ground.material.userData.clipMax = new Vector2(50,50);
  assert.ok(draw() < full.length);
  assert.equal(mesh.geometry.getIndexBuffer(), buffer);
});

test('thin instances use local transforms, opaque RGB tint and the live traffic count', t => {
  const { mesh, sync } = fixture(t);
  const cars=part(box());
  cars.isInstancedMesh=true;
  cars.instanceMatrix=new FlightStream(new Float32Array(3*16),16);
  cars.instanceColor=new FlightStream(new Float32Array(3*3),3);
  Matrix.Translation(5,8,9).copyToArray(cars.instanceMatrix.array,0);
  cars.instanceColor.setXYZ(0,.25,.5,.75);
  cars.count = 1;
  assert.ok(sync(mesh, cars));
  assert.equal(mesh.thinInstanceCount, 1);
  assert.deepEqual([...mesh.getVertexBuffer('world3').getFloatData(1)], [5,8,9,1]);
  assert.deepEqual([...mesh.getVertexBuffer('instanceColor').getFloatData(1)], [.25,.5,.75,1]);
  cars.count = 2;
  Matrix.Translation(16,0,0).copyToArray(cars.instanceMatrix.array,16);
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
  const owner = branch();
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
 const g=panel(),object=part(g,surface());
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
