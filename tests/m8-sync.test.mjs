import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import * as T from 'three';
import { createSyncProfile } from '../src/rendering/babylon/flight-pass-profile.js';
import { createGeometryLibrary } from '../src/rendering/babylon/geometry.js';
import { createTerrainMorpher } from '../src/scenery/terrain/terrain-morph.js';

test('object profile keeps detached, bounded slow calls and all sampled stage totals', () => {
  const canvas = {}, object = new T.Mesh(new T.PlaneGeometry());
  let now = 0;
  const profile = createSyncProfile(canvas, () => now);
  profile.begin();
  now += .5;
  profile.mark(0, object, 'material');
  for (let i = 1; i <= 514; i++) {
    now += 1;
    profile.mark(i, object, 'geometry');
  }
  const snapshot = canvas.syncProfile.snapshot();
  assert.equal(snapshot.discarded, 2);
  assert.equal(snapshot.rows.length, 512);
  assert.deepEqual(snapshot.totals.material, { calls: 1, ms: .5, max: .5 });
  assert.equal(snapshot.totals.geometry.calls, 514);
  assert.equal(snapshot.rows[0].frame, 3);
  snapshot.rows[0].frame = -1;
  assert.equal(canvas.syncProfile.snapshot().rows[0].frame, 3);
  const next = createSyncProfile(canvas);
  profile.dispose();
  assert.ok(canvas.syncProfile);
  next.dispose();
  assert.ok(!('syncProfile' in canvas));
});

test('streamed updates preserve full worker bounds on both views and invalidate stale boxes', async t => {
  const engine = new NullEngine(), scene = new Scene(engine);
  const morph = createTerrainMorpher({ workerFactory: () => null });
  t.after(() => { morph.dispose(); engine.dispose(); });
  const { sync } = createGeometryLibrary(scene);
  const main = new Mesh('main', scene), probe = new Mesh('probe', scene);
  const segments = 32;
  const source = new T.PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(source);
  mesh.userData = { compactTerrain: true, terrainVertices: {} };
  const position = source.attributes.position;
  const ring = { mesh, segments, baseHeights: new Float32Array(position.count),
    bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 } };
  await morph.prepare(ring, [ring]);
  source.setDrawRange(0, 3);
  assert.ok(sync(main, mesh));
  source.setDrawRange(3, 3);
  assert.ok(sync(probe, mesh));
  const geometry = main.geometry;
  assert.equal(probe.geometry, geometry);
  let scans = 0;
  const extend = geometry._updateExtend.bind(geometry);
  geometry._updateExtend = data => { scans++; extend(data); };
  for (const height of [35, -48]) {
    ring.baseHeights[position.count - 1] = height;
    await morph.prepare(ring, [ring]);
    assert.equal(source.userData.terrainBoundsVersion, position.version);
    assert.ok(sync(probe, mesh));
    for (const view of [main, probe, new Mesh('late', scene)]) {
      if (!view.geometry) assert.ok(sync(view, mesh));
      const box = view.getBoundingInfo();
      assert.deepEqual(box.minimum.asArray(), [source.boundingBox.min.x, source.boundingBox.min.y, source.boundingBox.min.z]);
      assert.deepEqual(box.maximum.asArray(), [source.boundingBox.max.x, source.boundingBox.max.y, source.boundingBox.max.z]);
      assert.equal(view.subMeshes[0].getBoundingInfo(), box);
    }
    assert.equal(scans, 0);
  }
  // Mutate the vertex buffer without republishing a worker box.
  for (let i = 0; i < position.count; i++) position.setY(i, 100);
  position.needsUpdate = true;
  assert.notEqual(source.userData.terrainBoundsVersion, position.version);
  assert.ok(sync(main, mesh));
  assert.equal(scans, 1);
  assert.equal(main.getBoundingInfo().maximum.y, 100);
});
