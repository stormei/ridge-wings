import {readRasterTile} from './raster-tile.js';
import {worldCoverTilesAt} from './worldcover.js';

// Kilde: NIBIO. SR16R (NLOD 1.0), adapted for visual scenery by RidgeWings.
// The compressed payload contains a presence bit per 16 m cell followed by
// three bytes per occupied cell. A harvest has a separate, non-species code.
export const HARVEST = 1 << 24;
const areas = new Set(['bjorli', 'romsdalen', 'andalsnes', 'molde', 'oppdal', 'frya', 'vaga', 'starmoen', 'voss']);
export const sr16TilesAt = location => worldCoverTilesAt(location).filter(id => areas.has(id));
export function decodeSR16(value) {
  const group = value & 3, h = (value >>> 2) & 127, c = (value >>> 9) & 127, s = (value >>> 16) & 255;
  return {
    group, harvest: Boolean(value & HARVEST),
    height: group && h !== 127 ? h * .5 : null,
    canopy: group && c !== 127 ? c : null,
    stems: group && s !== 255 ? Math.round(s * s / 4) : null
  };
}

function bitCount(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

// Cubics fitted offline to PROJ per small window, in fractional 16 m cells.
// The source remains in EPSG:25833. Do not interpolate labels or harvest flags.
function evaluate(a, u, v) {
  return a[0] + u * (a[1] + u * (a[3] + u * a[6] + v * a[7]) + v * (a[4] + v * a[8]))
    + v * (a[2] + v * (a[5] + v * a[9]));
}

export function createSR16Tile(meta, data) {
  const {id, width, height, projection} = meta;
  const words = Math.ceil(width * height / 32);
  const mask = new DataView(data.buffer, data.byteOffset, words * 4);
  // Byte address at each group of 32 cells avoids expanding empty mountains.
  const index = new Uint32Array(words);
  let end = words * 4;
  for (let i = 0; i < words; i++) {
    index[i] = end;
    end += 3 * bitCount(mask.getUint32(i * 4, true));
  }
  if (end !== data.length) throw Error('Invalid SR16 cell count for ' + id);
  function at(col, row) {
    if (!(col >= 0 && col < width && row >= 0 && row < height)) return 0;
    const n = row * width + col, word = n >>> 5, bit = 1 << (n & 31);
    const bits = mask.getUint32(word * 4, true);
    if (!(bits & bit)) return 0;
    const p = index[word] + 3 * bitCount(bits & (bit - 1));
    return data[p] & 3 ? data[p] | data[p + 1] << 8 | data[p + 2] << 16 : HARVEST;
  }
  return {id, width, height, projection, at, byteLength: data.byteLength + index.byteLength};
}

export function createSR16Sampler({lat, lon}, tiles) {
  const dx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), dz = -1 / 111320;
  const windows = tiles.map(({projection: p, at}) => ({
    x: lon - p.lon, z: lat - p.lat, col: p.col, row: p.row, at, bounds: p.bounds
  }));
  function sample(east, south) {
    const u = east * dx, v = south * dz;
    for (let i = 0; i < windows.length; i++) {
      const t = windows[i], x = t.x + u, y = t.z + v, b = t.bounds;
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      const value = t.at(Math.floor(evaluate(t.col, x, y)), Math.floor(evaluate(t.row, x, y)));
      if (value) return value;
    }
    return 0;
  }
  sample.gridAt = (east, south) => {
    const t = windows[0], u = t.x + east * dx, v = t.z + south * dz;
    return {col: evaluate(t.col, u, v), row: evaluate(t.row, u, v)};
  };
  sample.tiles = tiles;
  sample.byteLength = tiles.reduce((n, t) => n + t.byteLength, 0);
  return sample;
}

export async function loadSR16(location, {signal, fetchTile = fetch} = {}) {
  const ids = sr16TilesAt(location);
  const tiles = await Promise.all(ids.map(async id => {
    const base = '/vegetation/sr16/' + id;
    try {
      const response = await fetchTile(base + '.json', {signal});
      if (!response.ok) throw Error('SR16 HTTP ' + response.status);
      const meta = await response.json();
      if (meta.version !== 1 || meta.id !== id || !(meta.bytes > 0 && meta.bytes < 20000000))
        throw Error('Unsupported SR16 tile');
      const data = await readRasterTile(base + '.bin', meta.bytes, signal, fetchTile);
      return createSR16Tile(meta, data);
    } catch (error) {
      if (!signal?.aborted) console.warn('SR16 unavailable for ' + id, error);
      return null;
    }
  }));
  return createSR16Sampler(location, tiles.filter(Boolean));
}
