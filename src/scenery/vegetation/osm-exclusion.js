import {readRasterTile} from './raster-tile.js';

// OSM-only masks. Keep separate from both WorldCover and the thermal model.
export const EXCLUSION_SITES = {
  ENOP: [62.651323, 9.851646],
  ENRI: [61.545441, 10.061588],
  ENSM: [60.8790, 11.6720],
  ENBM: [60.6381, 6.4998],
  EDER: [50.498772, 9.954028],
  LFJF: [44.69531, 5.15479],
  LSZX: [47.1717, 9.03944],
  LFNS: [44.2866, 5.9308],
  NZOA: [-44.4867, 169.9857],
  ANDALSNES: [62.566, 7.69],
};
export const CELL_M = 2, SIDE = 3000;
const noExclusion = () => false;
noExclusion.byteLength = 0;

export async function loadOsmExclusion({icao}, {signal, fetchTile = fetch} = {}) {
  if (!Object.hasOwn(EXCLUSION_SITES, icao)) return noExclusion;
  try {
    const mask = await readRasterTile('/vegetation/osm/' + icao + '.bin', SIDE * SIDE / 8, signal, fetchTile);
    function excluded(east, south) {
      const x = Math.floor(east / CELL_M) + SIDE / 2, z = Math.floor(south / CELL_M) + SIDE / 2;
      if (!(x >= 0 && x < SIDE && z >= 0 && z < SIDE)) return false;
      const index = z * SIDE + x;
      return Boolean(mask[index >> 3] & (1 << (index & 7)));
    }
    excluded.byteLength = mask.byteLength;
    return excluded;
  } catch (error) {
    if (!signal?.aborted) console.warn('OSM exclusion unavailable for ' + icao, error);
    return noExclusion;
  }
}
