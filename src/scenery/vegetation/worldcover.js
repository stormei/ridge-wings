import {readRasterTile} from './raster-tile.js';

// Native ESA WorldCover 2021 v200 grid. Coordinates are cell edges in EPSG:4326.
// Keep these visual masks independent of the atmospheric land-class sampler.
export const WORLD_COVER_SCALE = 12000;
export const WORLD_COVER_CLASSES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100];

// West, south, east, north. Keep the simulator's launch areas and the
// Bjorli–Molde cinematic corridor on the same pixel lattice, including overlaps.
export const WORLD_COVER_BOUNDS = {
  bjorli: [7.98, 62.12, 8.58, 62.35],
  romsdalen: [7.71, 62.32, 8.28, 62.54],
  andalsnes: [7.42, 62.45, 7.94, 62.67],
  molde: [6.87, 62.60, 7.52, 62.86],
  oppdal: [9.61, 62.54, 10.09, 62.77],
  frya: [9.83, 61.43, 10.30, 61.66],
  vaga: [8.81, 61.76, 9.28, 61.99],
  starmoen: [11.44, 60.77, 11.90, 60.99],
  voss: [6.27, 60.53, 6.73, 60.75],
  wasserkuppe: [9.78, 50.39, 10.13, 50.61],
  aubenasson: [5.00, 44.58, 5.31, 44.81],
  schanis: [8.88, 47.06, 9.20, 47.28],
  sisteron: [5.77, 44.17, 6.09, 44.40],
  omarama: [169.83, -44.60, 170.14, -44.37],
};

export function worldCoverGrid(id) {
  const [west, south, east, north] = WORLD_COVER_BOUNDS[id].map(v => Math.round(v * WORLD_COVER_SCALE));
  return {west, north, width: east - west, height: north - south};
}

export function worldCoverTilesAt({lat, lon}) {
  // The film uses one origin for several distant shots. Ordinary flights
  // load just their departure tile, plus the alternate arrival from Molde.
  if (Math.abs(lat - 62.30) < 1e-5 && Math.abs(lon - 8.10) < 1e-5) {
    return ['bjorli', 'romsdalen', 'andalsnes', 'molde'];
  }
  const ids = Object.keys(WORLD_COVER_BOUNDS).filter(id => {
    const [w, s, e, n] = WORLD_COVER_BOUNDS[id];
    return lon >= w && lon < e && lat > s && lat <= n;
  });
  if (ids.includes('molde') && !ids.includes('andalsnes')) ids.push('andalsnes');
  return ids;
}

export function createWorldCoverSampler({lat, lon}, tiles) {
  const dx = WORLD_COVER_SCALE / (111320 * Math.cos(lat * Math.PI / 180));
  const dz = WORLD_COVER_SCALE / 111320;
  const x0 = lon * WORLD_COVER_SCALE, z0 = -lat * WORLD_COVER_SCALE;
  function sample(east, south) {
    const col = Math.floor(x0 + east * dx), row = Math.floor(z0 + south * dz);
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i], x = col - tile.west, z = tile.north + row;
      if (x >= 0 && x < tile.width && z >= 0 && z < tile.height) {
        const index = z * tile.width + x;
        return WORLD_COVER_CLASSES[(tile.data[index >> 1] >> ((index & 1) * 4)) & 15] ?? 0;
      }
    }
    return 0;
  }
  sample.tiles = tiles.map(t => t.id);
  sample.byteLength = tiles.reduce((sum, t) => sum + t.data.byteLength, 0);
  return sample;
}

export async function loadWorldCover(location, {signal, fetchTile = fetch} = {}) {
  const tiles = await Promise.all(worldCoverTilesAt(location).map(async id => {
    try {
      const grid = worldCoverGrid(id);
      const data = await readRasterTile('/vegetation/worldcover/' + id + '.bin', grid.width * grid.height / 2, signal, fetchTile);
      return {id, ...grid, data};
    } catch (error) {
      if (!signal?.aborted) console.warn('WorldCover unavailable for ' + id, error);
      return null;
    }
  }));
  return createWorldCoverSampler(location, tiles.filter(Boolean));
}
