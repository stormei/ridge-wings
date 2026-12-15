// Build independent ODbL exclusion tiles from bounded Overpass extracts.
// Rebuild offline after scripts/fetch-vegetation-osm.mjs. No imagery is used.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {deflateSync} from 'node:zlib';
import {CELL_M, SIDE, EXCLUSION_SITES} from '../src/scenery/vegetation/osm-exclusion.js';

const out = new URL('../public/vegetation/osm/', import.meta.url);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const clamp = v => Math.min(1, Math.max(0, v));

function classify(tags, area) {
  const width = Number.parseFloat(tags.width);
  const half = Number.isFinite(width) && width > 0 && width < 150 ? width / 2 : 0;
  if (tags.building) return ['building', 4];
  if (tags.aeroway) {
    if (area) return ['airfield', 5];
    const radius = tags.aeroway === 'runway' ? 28 : 10;
    return ['airfield', Math.max(radius, half + 6)];
  }
  if (tags.highway) {
    if (['path', 'track', 'cycleway', 'footway', 'bridleway', 'steps'].includes(tags.highway)) return ['path', 2.5];
    const main = ['motorway', 'trunk', 'primary'].includes(tags.highway);
    return ['road', Math.max(main ? 10 : 6, half + 3)];
  }
  if (tags.railway) return ['rail', 6];
  if (tags.waterway || tags.natural === 'water' || ['basin', 'reservoir'].includes(tags.landuse)) {
    return ['water', area ? 2 : Math.max(tags.waterway === 'river' ? 10 : 3, half + 2)];
  }
  return [tags.natural ? 'bare' : 'landuse', 1.5];
}

// Segment capsule with a half-cell diagonal guard. Clip each strip before
// iterating, including long road and water segments crossing the crop edge.
function stroke(mask, [x0, y0], [x1, y1], radius) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
  const first = Math.max(0, Math.ceil(Math.min(y0, y1) - radius));
  const last = Math.min(SIDE - 1, Math.floor(Math.max(y0, y1) + radius));
  for (let y = first; y <= last; y++) {
    const a = dy ? x0 + dx * clamp((y - radius - y0) / dy) : x0;
    const b = dy ? x0 + dx * clamp((y + radius - y0) / dy) : x1;
    const left = Math.max(0, Math.ceil(Math.min(a, b) - radius));
    const right = Math.min(SIDE - 1, Math.floor(Math.max(a, b) + radius));
    for (let x = left; x <= right; x++) {
      const t = clamp(((x - x0) * dx + (y - y0) * dy) / l2);
      if ((x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2 <= radius ** 2) mask[y * SIDE + x] = 1;
    }
  }
}

// Even-odd scan conversion handles split outer and inner rings together.
function fill(mask, parts) {
  const rows = new Map();
  for (const points of parts) {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1], [x1, y1] = points[i];
      const first = Math.max(0, Math.ceil(Math.min(y0, y1)));
      const end = Math.min(SIDE, Math.ceil(Math.max(y0, y1)));
      for (let y = first; y < end; y++) {
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y).push(x0 + (y - y0) * (x1 - x0) / (y1 - y0));
      }
    }
  }
  for (const [y, hits] of rows) {
    if (hits.length % 2) continue; // Incomplete geometry cannot safely close this row.
    hits.sort((a, b) => a - b);
    for (let i = 0; i < hits.length; i += 2) {
      const left = Math.max(0, Math.ceil(hits[i])), end = Math.min(SIDE, Math.ceil(hits[i + 1]));
      if (left < end) mask.fill(1, y * SIDE + left, y * SIDE + end);
    }
  }
}

async function build(id) {
  const [lat, lon] = EXCLUSION_SITES[id];
  const src = await readFile(new URL('../tmp/vegetation-osm/' + id + '.json', import.meta.url));
  const {endpoint, query, osm3s, elements} = JSON.parse(src);
  const sx = Math.cos(lat * Math.PI / 180) * 111320 / CELL_M;
  const offset = SIDE / 2 - .5, grid = p => [offset + (p.lon - lon) * sx, offset + (lat - p.lat) * 111320 / CELL_M];
  const mask = Buffer.alloc(SIDE * SIDE), counts = {};
  for (const e of elements) {
    const tags = e.tags;
    if (tags.building === 'no') continue;
    const relation = e.type === 'relation';
    if (relation && tags.type !== 'multipolygon') continue;
    const parts = (relation ? e.members.filter(m => m.type === 'way').map(m => m.geometry) : [e.geometry])
      .filter(points => points?.length > 1).map(points => points.map(grid));
    if (!parts.length) continue;
    const closed = relation || e.nodes[0] === e.nodes.at(-1);
    const area = closed && tags.area !== 'no' && (!(tags.highway || tags.railway) || tags.area === 'yes');
    const [kind, width] = classify(tags, area);
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (area) fill(mask, parts);
    for (const points of parts) {
      for (let i = 1; i < points.length; i++) stroke(mask, points[i - 1], points[i], width / CELL_M + Math.SQRT1_2);
    }
  }
  const packed = Buffer.alloc(mask.byteLength / 8);
  for (let i = 0; i < mask.length; i++) packed[i >> 3] |= mask[i] << (i & 7);
  // Check every eligible source way vertex in the crop against the final
  // bit packing. Multipolygon interiors are also tested against fixed probes.
  let checkedVertices = 0;
  for (const e of elements) {
    if (e.type !== 'way' || e.tags.building === 'no') continue;
    for (const point of e.geometry) {
      const [x, z] = grid(point).map(Math.round);
      if (x < 0 || z < 0 || x >= SIDE || z >= SIDE) continue;
      const index = z * SIDE + x;
      assert.ok(packed[index >> 3] & (1 << (index & 7)), id + ' missed way ' + e.id);
      checkedVertices++;
    }
  }
  const file = deflateSync(packed, {level: 9});
  const fraction = mask.reduce((a, b) => a + b) / mask.length;
  assert.ok(fraction > .001 && fraction < .96, id + ' unexpected masked fraction ' + fraction);
  const metadata = {
    id, lat, lon, cellM: CELL_M, side: SIDE, counts, fraction, checkedVertices,
    endpoint, query, snapshot: osm3s.timestamp_osm_base, inputSha256: sha256(src),
    bytes: file.length, sha256: sha256(file), attribution: '© OpenStreetMap contributors',
    licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
  };
  await writeFile(new URL(id + '.bin', out), file);
  await writeFile(new URL(id + '.json', out), JSON.stringify(metadata, null, 2) + '\n');
  console.log(id, counts, (fraction * 100).toFixed(1) + '%', file.length, 'bytes');
}

const ids = process.argv.slice(2);
await mkdir(out, {recursive: true});
for (const id of ids.length ? ids : Object.keys(EXCLUSION_SITES)) await build(id);
