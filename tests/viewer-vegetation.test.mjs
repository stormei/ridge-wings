import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {groundGeometry} from '../src/scenery/airfield/ground.js';
import {PixelField} from '../src/rendering/babylon/pixel-field.js';
import {ALTITUDES, VIEWS} from '../src/scenery/vegetation/viewer-camera.js';
import {CLASSES, EXTENT, SITE, inventoryMaterial, probeTerrain, terrainGeometry} from '../src/scenery/vegetation/viewer-terrain.js';
import {WORLD_COVER_CLASSES} from '../src/scenery/vegetation/worldcover.js';
import {HARVEST} from '../src/scenery/vegetation/sr16.js';
import {isMappedVegetationExclusion} from '../src/scenery/vegetation/habitat.js';

test('tree bases sit on the Bjorli viewer mesh across all grid spacing changes', () => {
  // A non-planar synthetic ridge makes bilinear interpolation distinguishable
  // from interpolation on the two individual triangles of each cell.
  const {geometry, sampleHeight} = terrainGeometry((x, z) => 75 * Math.sin(x / 23) * Math.sin(z / 17));
  const p = geometry.attributes.position.array;
  const indices = geometry.index.array;
  let maxError = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
    const x = (p[a] + 2 * p[b] + 5 * p[c]) / 8;
    const y = (p[a + 1] + 2 * p[b + 1] + 5 * p[c + 1]) / 8;
    const z = (p[a + 2] + 2 * p[b + 2] + 5 * p[c + 2]) / 8;
    maxError = Math.max(maxError, Math.abs(y - sampleHeight(x, z)));
  }
  assert.ok(maxError < .00001, `Maximum contact error was ${maxError} m`);
  assert.equal(sampleHeight(EXTENT + 1, 0), null);
  assert.equal(sampleHeight(0, -EXTENT - 1), null);
  assert.equal(sampleHeight(EXTENT, EXTENT), p.at(-2));
  geometry.dispose();
});

test('Bjorli inspection poses and class keys stay in the source frame', () => {
  assert.equal(SITE.icao, 'ENLB');
  assert.deepEqual(CLASSES.map(([code]) => code), WORLD_COVER_CLASSES);
  for (const height of ALTITUDES) assert.equal(VIEWS[height][0][2], height);
  for (const [eye, target] of Object.values(VIEWS)) {
    for (const [x, z] of [eye, target]) assert.ok(Math.max(Math.abs(x), Math.abs(z)) < EXTENT);
  }
  assert.deepEqual(VIEWS.overhead[0].slice(0, 2), VIEWS.overhead[1].slice(0, 2));
  const [x, z] = VIEWS.interior[0];
  assert.equal(isMappedVegetationExclusion(x, z), false);
});

test('SR16 diagnostics preserve native cell centres, source rows and the distinct harvest class', () => {
  const geometry = groundGeometry([-8, 0, -8, 24, 0, 8],{deferSurface:true});
  const sr16 = {
    tiles: [{width: 3, height: 2, at: (x, y) => [1, 2, 3, HARVEST, 0, 0x707001][y * 3 + x]}],
    gridAt: (x, z) => ({col: 1 + x / 16, row: 1 + z / 16})
  };
  const material = inventoryMaterial(geometry, sr16);
  const cells = material.uniforms.cells.value;
  assert.ok(cells instanceof PixelField);
  assert.deepEqual([...cells.image.data], [1, 2, 3, 4, 0, 1]);
  const uv = geometry.attributes.uv;
  assert.deepEqual([0, 1].map(i => [Math.floor(uv.getX(i) * 3), Math.floor(uv.getY(i) * 2)]), [[0, 0], [2, 1]]);
  let disposed = false;
  cells.onDisposeObservable.add(() => { disposed = true; });
  material.dispose();
  assert.equal(disposed, true);
  geometry.dispose();
});

test('the inventory marker intersects the first terrain surface, excluding sky and out-of-bounds points', () => {
  const terrain = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 100 ? null : Math.max(0, 20 - Math.abs(x - 40));
  const eye = new Vector3(0, 10, 5);
  const hit = probeTerrain(eye, new Vector3(1, 0, 0), terrain);
  assert.ok(Math.abs(hit.x - 30) < .001 && hit.z === 5);
  assert.deepEqual(probeTerrain(eye, new Vector3(0, -1, 0), terrain), {x: 0, z: 5});
  assert.equal(probeTerrain(eye, new Vector3(1, 1, 0).normalize(), terrain), null);
  assert.equal(probeTerrain(eye, new Vector3(0, 0, -1), terrain), null);
});
