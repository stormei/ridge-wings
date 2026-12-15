import * as THREE from 'three';
import {inventorySurface,groundSurface} from './viewer-surface.js';
import {loadBjorliDtm1, sampleBjorliDtm1} from '../bjorli/bjorli-dtm1.js';
import {loadBjorliDtm10, sampleBjorliDtm10} from '../bjorli/bjorli-dtm10.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {bjorliApronTerrainHeight, createBjorliApron, isBjorliRunwayRoute} from '../bjorli/bjorli-airfield-surfaces.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from '../bjorli/bjorli-vegetation-exclusions.js';
import {createMappedScenery} from '../bjorli/bjorli-scenery.js';
import {createBjorliRunwayMaterial} from '../runway-surface.js';
import {createRunwayMarkings} from '../scenery-surfaces.js';
import {WORLD_COVER_SCALE} from './worldcover.js';
import {HARVEST} from './sr16.js';
import {crownRelief} from './forest-relief.js';
import {createGroundColour} from './ground-colour.js';

export const SITE = {
  icao: 'ENLB', lat: 62.235, lon: 8.245278, elevationM: 583, treelineM: 1080,
  headingDeg: BJORLI_RUNWAY.headingDeg, runwayM: BJORLI_RUNWAY.lengthM, widthM: BJORLI_RUNWAY.widthM
};

// 16 km square in the simulator's east/south frame. Share vertex rows across
// resolution changes. Trees, roads and camera use the exact two triangle planes.
export const EXTENT = 8000;
const steps = [[960, 8], [2880, 30], [EXTENT, 64]];
const axis = [0];
for (const [limit, spacing] of steps) {
  while (axis.at(-1) < limit) axis.push(axis.at(-1) + spacing);
}
const centre = axis.length - 1;
axis.unshift(...axis.slice(1).reverse().map(x => -x));
const size = axis.length;

function gridIndex(metres) {
  const distance = Math.abs(metres);
  let position = 0, start = 0;
  for (const [end, spacing] of steps) {
    position += (Math.min(distance, end) - start) / spacing;
    if (distance <= end) break;
    start = end;
  }
  return centre + Math.sign(metres) * position;
}

export function terrainGeometry(height) {
  const positions = new Float32Array(size * size * 3);
  const indices = new Uint32Array((size - 1) ** 2 * 6);
  let p = 0, k = 0;
  for (let row = 0; row < size; row++) {
    const z = axis[row];
    for (let col = 0; col < size; col++) {
      const x = axis[col];
      positions[p++] = x;
      positions[p++] = height(x, z);
      positions[p++] = z;
      if (col && row) {
        const d = row * size + col, a = d - size - 1;
        indices[k++] = a; indices[k++] = d - 1; indices[k++] = a + 1;
        indices[k++] = a + 1; indices[k++] = d - 1; indices[k++] = d;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  function sampleHeight(x, z) {
    if (Math.max(Math.abs(x), Math.abs(z)) > EXTENT) return null;
    const u = gridIndex(x), v = gridIndex(z);
    const col = Math.min(size - 2, Math.floor(u)), row = Math.min(size - 2, Math.floor(v));
    const i = (row * size + col) * 3 + 1, j = i + size * 3;
    const dx = u - col, dz = v - row;
    const b = positions[i + 3], c = positions[j];
    return dx + dz <= 1
      ? positions[i] * (1 - dx - dz) + b * dx + c * dz
      : positions[j + 3] * (dx + dz - 1) + b * (1 - dz) + c * (1 - dx);
  }
  return {geometry, sampleHeight};
}

const heading = THREE.MathUtils.degToRad(SITE.headingDeg);
const sin = Math.sin(heading), cos = Math.cos(heading);
function gradedHeight(x, z) {
  const height = sampleBjorliDtm1(x, z, sampleBjorliDtm10(x, z)) - SITE.elevationM;
  const e = x - BJORLI_RUNWAY.centerX, s = z - BJORLI_RUNWAY.centerZ;
  const across = Math.abs(e * cos + s * sin), along = Math.abs(e * sin - s * cos);
  const fade = THREE.MathUtils.clamp((90 - across) / 35, 0, 1)
    * THREE.MathUtils.clamp((SITE.runwayM / 2 + 90 - along) / 55, 0, 1);
  return bjorliApronTerrainHeight(x, z, height * (1 - fade));
}

// Code, class, natural ground colour and diagnostic colour. The first two are
// geographical inputs, while both palettes are for the evaluation scene only.
export const CLASSES = [
  [0, 'No data', 0x808369, 0x40474c],
  [10, 'Trees', 0x3e5037, 0x26734a],
  [20, 'Shrubs', 0x6a6d4e, 0x9db546],
  [30, 'Grass', 0x898b5b, 0xe0de74],
  [40, 'Crops', 0x9da36d, 0xe6a348],
  [50, 'Built area', 0x75796c, 0xc96564],
  [60, 'Bare', 0x88857b, 0xb3aca4],
  [70, 'Snow / ice', 0xe1e5e3, 0xf6fcff],
  [80, 'Water', 0x355865, 0x388dcc],
  [90, 'Wetland', 0x74754c, 0x3bb9b0],
  [95, 'Mangroves', 0x42694b, 0x68c587],
  [100, 'Moss / lichen', 0x88815d, 0xbd93ca]
];

// Diagnostic palette only. Keep the native SR16 cell boundaries and sample
// them with nearest filtering, independently of the WorldCover ground tint.
export const SR16_CLASSES = [
  ['No estimate', 0x3c4851], ['Spruce', 0x149f90], ['Pine', 0xf1b956],
  ['Broadleaf', 0xa6de6a], ['Harvest', 0xdc766b]
];

export function inventoryMaterial(geometry, sr16) {
  const tile = sr16.tiles[0];
  const {width, height} = tile;
  const data = new Uint8Array(width * height);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const packed = tile.at(col, row);
      data[row * width + col] = packed & HARVEST ? 4 : packed & 3;
    }
  }
  // Project the viewer's mesh vertices once, on demand. Across an 8–64 m
  // triangle the native UTM grid varies almost linearly in local metres.
  const pos = geometry.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i = 0; i < pos.count; i++) {
    const {col, row} = sr16.gridAt(pos.getX(i), pos.getZ(i));
    uv.setXY(i, col / width, row / height);
  }
  geometry.setAttribute('uv', uv);
  const cells = new THREE.DataTexture(data, width, height, THREE.RedFormat);
  cells.needsUpdate = true;
  const palette = SR16_CLASSES.map(([, color]) => new THREE.Color(color));
  const material = new THREE.Material();
  material.uniforms = {cells: {value: cells}, palette: {value: palette}};
  material.userData.createBabylonMaterial = (scene,texture) => inventorySurface(scene,texture(cells),palette);
  material.addEventListener('dispose', () => cells.dispose());
  return material;
}

// Probe the ground even with vegetation overlaid. Bisection against the
// viewer's height sampler avoids raycasting all 557,568 triangles per hover.
export function probeTerrain(eye, direction, sampleHeight) {
  const distance = t => {
    const ground = sampleHeight(eye.x + direction.x * t, eye.z + direction.z * t);
    return ground === null ? null : eye.y + direction.y * t - ground;
  };
  for (let t = 2; t <= 30000; t += 2) {
    const delta = distance(t);
    if (delta === null) return null;
    if (delta > 0) continue;
    let lo = t - 2, hi = t;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (distance(mid) > 0) lo = mid;
      else hi = mid;
    }
    return {x: eye.x + direction.x * hi, z: eye.z + direction.z * hi};
  }
  return null;
}

function coverMap(worldCover, sr16) {
  // Preserve the source grid edges at this latitude. Albedo filters through
  // mipmaps, alpha keeps the class slot for unfiltered diagnostic texelFetch.
  const dx = WORLD_COVER_SCALE / (111320 * Math.cos(SITE.lat * Math.PI / 180));
  const dz = WORLD_COVER_SCALE / 111320;
  const x0 = SITE.lon * WORLD_COVER_SCALE, z0 = -SITE.lat * WORLD_COVER_SCALE;
  const west = Math.floor(x0 - EXTENT * dx), north = Math.floor(z0 - EXTENT * dz);
  const width = Math.ceil(x0 + EXTENT * dx) - west, height = Math.ceil(z0 + EXTENT * dz) - north;
  const data = new Uint8Array(width * height * 4), slots = new Uint8Array(256);
  const colors = CLASSES.map(([code, , , color], slot) => {
    slots[code] = slot;
    return new THREE.Color(color);
  });
  const classes = new Set();
  let offset = 0;
  for (let row = 0; row < height; row++) {
    const z = (north + row + .5 - z0) / dz;
    for (let col = 0; col < width; col++) {
      const x = (west + col + .5 - x0) / dx;
      const code = worldCover(x, z);
      classes.add(code);
      const slot = slots[code];
      // In the synthetic summer terrain, leave a lighter understory where
      // the inventory records removal. Alpha retains the original ESA class.
      const cut = code === 10 && sr16?.(x, z) === HARVEST;
      const color = cut ? 0x777149 : CLASSES[slot][2];
      data[offset++] = color >> 16;
      data[offset++] = color >> 8;
      data[offset++] = color;
      data[offset++] = slot;
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const groundColour = createGroundColour(1, {photographic: false});
  const transform = groundColour.set(0, map, (west - x0) / dx, (north - z0) / dz, width / dx, height / dz);
  return {map, transform, colors, classes, groundColour};
}

async function groundMaterial(worldCover, sunDirection, sr16) {
  const loader = new THREE.TextureLoader();
  const [soil, grass] = await Promise.all([
    loader.loadAsync('/textures/terrain/bjorli/ground-color.jpg'),
    loader.loadAsync('/scenery/voss-ground-sample/grass-color.jpg')
  ]);
  for (const texture of [soil, grass]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
  }
  const {map, transform, colors, classes, groundColour} = coverMap(worldCover, sr16);
  const diagnostic = {value: false};
  const relief = crownRelief(), shadow = {value: 1};
  const material = new THREE.Material();
  material.userData.createBabylonMaterial = (scene,texture) => groundSurface(scene,{
    soil:texture(soil),grass:texture(grass),land:texture(map),relief:texture(relief),
    transform,colors,sunDirection,shadow,diagnostic
  });
  material.addEventListener('dispose', () => { map.dispose(); soil.dispose(); grass.dispose(); relief.dispose(); });
  return {material, diagnostic, classes, shadow, relief, groundColour};
}

export async function createViewerTerrain(scene, worldCover, sunDirection, sr16) {
  const [{material, diagnostic, classes, shadow, relief, groundColour}] = await Promise.all([
    groundMaterial(worldCover, sunDirection, sr16), loadBjorliDtm1(), loadBjorliDtm10()
  ]);
  const {geometry, sampleHeight} = terrainGeometry(gradedHeight);
  const ground = new THREE.Mesh(geometry, material);
  let inventory;
  scene.add(ground);

  const runway = new THREE.Group();
  runway.rotation.y = Math.PI - heading;
  runway.position.set(BJORLI_RUNWAY.centerX, 0, BJORLI_RUNWAY.centerZ);
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(SITE.widthM, SITE.runwayM),
    createBjorliRunwayMaterial(SITE.widthM, SITE.runwayM));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = .35;
  const paint = new THREE.MeshBasicMaterial({color: 0xe8e5d7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4});
  runway.add(asphalt, new THREE.Mesh(createRunwayMarkings(SITE.widthM, SITE.runwayM), paint));
  const apron = createBjorliApron(sampleHeight);
  scene.add(runway, apron);
  const scenery = createMappedScenery({
    scene, sampleHeight, isReady: () => true, name: 'BJORLI',
    data: {...BJORLI_VEGETATION_EXCLUSIONS, roads: BJORLI_VEGETATION_EXCLUSIONS.roads.filter(route => !isBjorliRunwayRoute(route))}
  });
  // Static reference scene, independent of the simulator and traffic clock.
  scenery.update(null, 0);
  return {
    sampleHeight, classes, shadow, reliefMap: relief, groundColour, sr16,
    showCover(value, source) {
      const showInventory = value && source === 'sr16' && sr16?.tiles.length;
      if (showInventory) inventory ??= inventoryMaterial(geometry, sr16);
      ground.material = showInventory ? inventory : material;
      diagnostic.value = value && !showInventory;
      runway.visible = apron.visible = scenery.root.visible = !value;
    },
    dispose() {
      scenery.dispose();
      geometry.dispose();
      material.dispose();
      inventory?.dispose();
      for (const group of [runway, apron]) group.traverse(obj => {
        if (!obj.isMesh) return;
        obj.geometry.dispose();
        obj.material.dispose();
      });
      scene.remove(ground, runway, apron);
    }
  };
}
