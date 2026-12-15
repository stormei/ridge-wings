import * as THREE from 'three';
import {random} from './habitat.js';

// As the individual crowns get smaller than a pixel, retain some relief in
// the forest albedo. A periodic height texture costs one filtered sample and
// changes with sun bearing without extra geometry or render passes.
export function crownRelief() {
  const size = 512, heights = new Float32Array(size * size);
  const index = (x, z) => (x & (size - 1)) + (z & (size - 1)) * size;
  for (let i = 0; i < 12500; i++) {
    const x = random(i, 1) * size, z = random(i, 2) * size;
    const radius = 2.3 + random(i, 3) * 2, h = .52 + .48 * random(i, 4);
    for (let j = Math.ceil(z - radius); j <= z + radius; j++) {
      for (let k = Math.ceil(x - radius); k <= x + radius; k++) {
        const id = index(k, j), r2 = (x - k) ** 2 + (z - j) ** 2;
        heights[id] = Math.max(heights[id], h * (1 - r2 / radius ** 2));
      }
    }
  }
  const packed = new Uint8ClampedArray(size * size * 4);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const i = index(x, z);
    packed[4 * i] = 128 + 210 * (heights[index(x - 1, z)] - heights[index(x + 1, z)]);
    packed[4 * i + 1] = 128 + 210 * (heights[index(x, z - 1)] - heights[index(x, z + 1)]);
    packed[4 * i + 2] = heights[i] * 255;
    packed[4 * i + 3] = 255;
  }
  const texture = new THREE.DataTexture(new Uint8Array(packed.buffer), size, size);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
