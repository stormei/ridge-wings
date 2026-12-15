// Extract only native 10 m Map blocks, never overviews, WMS colours or composites.
// Run with Node 22. See docs/worldcover.md for the public AWS source and licence.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {deflateSync, inflateSync} from 'node:zlib';
import {
  WORLD_COVER_BOUNDS, WORLD_COVER_CLASSES, WORLD_COVER_SCALE as scale, worldCoverGrid,
} from '../src/scenery/vegetation/worldcover.js';

const out = new URL('../public/vegetation/worldcover/', import.meta.url);
const root = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/';
const span = 3 * scale;
const sha256 = data => createHash('sha256').update(data).digest('hex');
const headers = new Map();

async function range(url, first, last, etag) {
  for (let attempt = 0; ; attempt++) {
    try {
      const headers = {Range: 'bytes=' + first + '-' + last};
      if (etag) headers['If-Match'] = etag;
      const response = await fetch(url, {headers, signal: AbortSignal.timeout(30000)});
      assert.equal(response.status, 206, url + ' HTTP ' + response.status);
      assert.ok(response.headers.get('content-range').startsWith('bytes ' + first + '-' + last + '/'));
      const data = Buffer.from(await response.arrayBuffer());
      assert.equal(data.length, last - first + 1);
      return {data, etag: response.headers.get('etag')};
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(500 * 2 ** attempt);
    }
  }
}

// This is intentionally specific to the ESA 2021 v200 AWS COGs. Validate
// their first IFD, native pixel scale and top-left tie point before cropping.
async function source(west, north) {
  const lat = north / scale - 3, lon = west / scale;
  const id = (lat < 0 ? 'S' : 'N') + String(Math.abs(lat)).padStart(2, '0')
    + (lon < 0 ? 'W' : 'E') + String(Math.abs(lon)).padStart(3, '0');
  if (headers.has(id)) return headers.get(id);
  const url = root + 'ESA_WorldCover_10m_2021_v200_' + id + '_Map.tif';
  const {data, etag} = await range(url, 0, 32767);
  assert.equal(data.readUInt32LE(0), 0x002a4949, 'Expected little-endian TIFF');
  const ifd = data.readUInt32LE(4), tags = {};
  for (let i = 0; i < data.readUInt16LE(ifd); i++) {
    const offset = ifd + 2 + 12 * i;
    tags[data.readUInt16LE(offset)] = data.readUInt32LE(offset + 8);
  }
  const block = tags[322], cols = Math.ceil(span / block);
  assert.deepEqual([tags[256], tags[257], tags[258], tags[259], tags[277], tags[317], tags[323]],
    [span, span, 8, 8, 1, 1, block], 'Expected UInt8 DEFLATE tiles without prediction');
  for (const i of [0, 8]) assert.equal(data.readDoubleLE(tags[33550] + i), 1 / scale);
  assert.equal(data.readDoubleLE(tags[33922] + 24), lon);
  assert.equal(data.readDoubleLE(tags[33922] + 32), lat + 3);
  assert.ok(data.includes('EPSG:4326') && data.includes('LandCover Map') && data.includes('V2.0.0'));
  const address = i => data.readUInt32LE(tags[324] + i * 4);
  const size = i => data.readUInt32LE(tags[325] + i * 4);
  const info = {block, cols, address, size, url, etag};
  headers.set(id, info);
  return info;
}

async function crop(grid, west, north, pixels) {
  const {block, cols, address, size, url, etag} = await source(west, north);
  const dx = west - grid.west, dy = grid.north - north;
  const left = Math.max(-dx, 0), top = Math.max(-dy, 0);
  const right = Math.min(span, grid.width - dx), bottom = Math.min(span, grid.height - dy);
  const blocks = createHash('sha256');
  // One contiguous S3 range per intersecting block row.
  for (let y = Math.floor(top / block) * block; y < bottom; y += block) {
    const first = y / block * cols + Math.floor(left / block);
    const last = y / block * cols + Math.floor((right - 1) / block);
    const base = address(first);
    const {data} = await range(url, base, address(last) + size(last) - 1, etag);
    for (let i = first; i <= last; i++) {
      const x = i % cols * block, offset = address(i) - base;
      const compressed = data.subarray(offset, offset + size(i));
      blocks.update(compressed);
      const tile = inflateSync(compressed, {maxOutputLength: block * block});
      assert.equal(tile.length, block * block);
      const x0 = Math.max(x, left), x1 = Math.min(x + block, right);
      for (let row = Math.max(top, y); row < Math.min(bottom, y + block); row++) {
        const start = (row - y) * block + x0 - x;
        tile.copy(pixels, (row + dy) * grid.width + x0 + dx, start, start + x1 - x0);
      }
    }
  }
  return {url, etag, blocksSha256: blocks.digest('hex')};
}

async function build(id) {
  const grid = worldCoverGrid(id), sources = [];
  const pixels = Buffer.alloc(grid.width * grid.height, 255);
  for (let north = Math.ceil(grid.north / span) * span; north > grid.north - grid.height; north -= span) {
    for (let west = Math.floor(grid.west / span) * span; west < grid.west + grid.width; west += span) {
      sources.push(await crop(grid, west, north, pixels));
    }
  }
  const packed = Buffer.alloc(pixels.length / 2), counts = new Uint32Array(256);
  const palette = new Uint8Array(256);
  WORLD_COVER_CLASSES.forEach((code, i) => palette[code] = i);
  for (let i = 0; i < pixels.length; i++) {
    counts[pixels[i]]++;
    packed[i >> 1] |= palette[pixels[i]] << ((i & 1) * 4);
  }
  const histogram = {};
  counts.forEach((n, code) => {
    if (!n) return;
    assert.ok(WORLD_COVER_CLASSES.includes(code), 'Unrecognised class ' + code);
    histogram[code] = n;
  });
  const file = deflateSync(packed, {level: 9});
  const info = {
    id, bounds: WORLD_COVER_BOUNDS[id], grid, sources, histogram,
    pixelsSha256: sha256(pixels), bytes: file.length, sha256: sha256(file),
    retrieved: new Date().toISOString().slice(0, 10),
    attribution: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
    licence: 'https://creativecommons.org/licenses/by/4.0/',
  };
  await writeFile(new URL(id + '.bin', out), file);
  await writeFile(new URL(id + '.json', out), JSON.stringify(info, null, 2) + '\n');
  console.log(id, file.length, 'bytes, tree cover', (100 * counts[10] / pixels.length).toFixed(1) + '%');
}

const ids = process.argv.slice(2);
for (const id of ids) assert.ok(Object.hasOwn(WORLD_COVER_BOUNDS, id), 'Unknown area ' + id);
await mkdir(out, {recursive: true});
for (const id of ids.length ? ids : Object.keys(WORLD_COVER_BOUNDS)) await build(id);
