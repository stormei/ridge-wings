import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGroundColour} from '../src/scenery/vegetation/ground-colour.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';

test('the same plant samples north-first class data and flipped aerial imagery at the same location', () => {
  const cover = new THREE.DataTexture(null, 512, 256);
  const photo = new THREE.CanvasTexture({width: 2048, height: 1024});
  for (const map of [cover, photo]) {
    const colour = createGroundColour(1, {photographic: map === photo});
    const grid = colour.set(0, map, -896, 224, 1792, 896);
    const uv = (east, south) => [east * grid.x + grid.z, south * grid.y + grid.w];
    assert.deepEqual(uv(-896, 224), [0, map === photo ? 1 : 0]);
    assert.deepEqual(uv(448, 448), [.75, map === photo ? .75 : .25]);
    assert.deepEqual(uv(896, 1120), [1, map === photo ? 0 : 1]);
    const mip = colour.uniforms.terrainColourMip.value[0];
    assert.equal(2 ** mip * 1792 / map.image.width, 14);
  }
});

test('all foliage levels see terrain replacements without retaining or disposing the previous image', () => {
  const groundColour = createGroundColour(2);
  const {materials} = forestMaterials({groundColour});
  const original = new THREE.CanvasTexture({width: 1024});
  const detail = new THREE.CanvasTexture({width: 4096});
  original.addEventListener('dispose', () => assert.fail('Terrain owns its textures'));
  groundColour.set(1, original, 0, 0, 7168, 7168);
  groundColour.set(0, detail, -120, -270, 2048, 2048);
  groundColour.set(1, detail, 0, 0, 7168, 7168);
  groundColour.set(0, null);
  for (const material of materials.slice(0, 4)) {
    const {terrainColourMaps, terrainColourGrids, terrainColourMip} = material.uniforms;
    assert.deepEqual(terrainColourMaps.value, [null, detail]);
    assert.deepEqual(terrainColourGrids.value[0].toArray(), [0, 0, 0, 0]);
    assert.deepEqual([...terrainColourMip.value], [0, 3]);
    assert.match(material.fragmentShader, /textureLod\(terrainColourMaps\[1\]/);
  }
  assert.doesNotMatch(materials[4].fragmentShader, /terrainColourMaps/);
  for (const material of materials) material.dispose();
});
