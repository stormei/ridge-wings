import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {inflateSync} from 'node:zlib';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {EXCLUSION_SITES} from '../src/scenery/vegetation/osm-exclusion.js';
import {
  createWorldCoverSampler, loadWorldCover, WORLD_COVER_BOUNDS, WORLD_COVER_CLASSES, worldCoverGrid,
} from '../src/scenery/vegetation/worldcover.js';

const bjorli = {lat: 62.235, lon: 8.245278};
const fetchTile = async url => new Response(await readFile(new URL('../public' + url, import.meta.url)));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('WorldCover native cell centres, edges, axis signs, unknown cells and both nibbles', () => {
  const origin = {lat: 0, lon: 0};
  const sample = createWorldCoverSampler(origin, [
    {id: 'test', west: -1, north: 1, width: 2, height: 2, data: new Uint8Array([0x21, 0xba])},
  ]);
  assert.equal(sample(-4, -4), 10);
  assert.equal(sample(4, -4), 20);
  assert.equal(sample(-4, 4), 95);
  assert.equal(sample(0, 0), 100);
  assert.equal(sample(10, 0), 0);
  assert.equal(sample(0, -10), 0);
  assert.equal(sample(NaN, 0), 0);
});

test('All browser tiles decode to the SHA-256 of the original full-resolution Map class cells', async () => {
  for (const [id, bounds] of Object.entries(WORLD_COVER_BOUNDS)) {
    const tile = new URL('../public/vegetation/worldcover/' + id, import.meta.url);
    const metadata = JSON.parse(await readFile(new URL(tile.href + '.json')));
    const compressed = await readFile(new URL(tile.href + '.bin'));
    assert.deepEqual(metadata.bounds, bounds);
    assert.deepEqual(metadata.grid, worldCoverGrid(id));
    assert.equal(sha256(compressed), metadata.sha256, id);
    const packed = inflateSync(compressed);
    const raw = Buffer.alloc(metadata.grid.width * metadata.grid.height);
    assert.equal(packed.length * 2, raw.length);
    for (let i = 0; i < packed.length; i++) {
      raw[i * 2] = WORLD_COVER_CLASSES[packed[i] & 15];
      raw[i * 2 + 1] = WORLD_COVER_CLASSES[packed[i] >> 4];
    }
    assert.equal(sha256(raw), metadata.pixelsSha256, id);
    assert.equal(raw.indexOf(0), -1, id);
  }
});

test('Bjorli runway and lake controls resolve to built-up and water, with tree cover southwest', async () => {
  const sample = await loadWorldCover(bjorli, {fetchTile});
  assert.deepEqual(sample.tiles, ['bjorli']);
  const {headingDeg, centerX, centerZ} = BJORLI_RUNWAY;
  const heading = headingDeg * Math.PI / 180;
  for (let a = -400; a <= 400; a += 20) {
    assert.equal(sample(centerX + a * Math.sin(heading), centerZ - a * Math.cos(heading)), 50);
  }
  for (const [x, z] of [[8200, 1250], [9800, 1850], [11000, 2850]]) assert.equal(sample(x, z), 80);
  assert.equal(sample(-600, 300), 10);
  assert.equal(sample(-20000, 100), 0);
});

test('Every flight origin has native Map coverage throughout a 24 km square', async () => {
  const {ANDALSNES, ...sites} = EXCLUSION_SITES;
  const fields = {...sites, ENLB: [bjorli.lat, bjorli.lon], ENML: [62.745594, 7.267617], VÅGÅ: [61.8759, 9.0432]};
  for (const [id, [lat, lon]] of Object.entries(fields)) {
    const sample = await loadWorldCover({lat, lon}, {fetchTile});
    for (const x of [-12000, 0, 12000]) {
      for (const z of [-12000, 0, 12000]) assert.ok(sample(x, z), id + ' at ' + x + ',' + z);
    }
  }
});

test('Showcase origin covers the distant Molde fjord, Åndalsnes, Trollveggen and the Bjorli airfield', async () => {
  const origin = {lat: 62.30, lon: 8.10};
  const sample = await loadWorldCover(origin, {fetchTile});
  function at(lat, lon) {
    return sample((lon - origin.lon) * 111320 * Math.cos(origin.lat * Math.PI / 180), (origin.lat - lat) * 111320);
  }
  assert.equal(at(62.72, 7.16), 80);
  assert.equal(at(62.567, 7.688), 60);
  assert.equal(at(62.483159, 7.72108), 60);
  assert.equal(at(bjorli.lat, bjorli.lon), 50);
  assert.ok(at(62.4295, 7.9704));
});

test('Southern hemisphere, COG seams and unavailable coverage', async () => {
  const omarama = await loadWorldCover({lat: -44.4867, lon: 169.9857}, {fetchTile});
  assert.ok(omarama(0, 0));
  const vaga = await loadWorldCover({lat: 61.8759, lon: 9.0432}, {fetchTile});
  const seam = (9 - 9.0432) * 111320 * Math.cos(61.8759 * Math.PI / 180);
  for (let x = -10; x <= 10; x++) assert.ok(vaga(seam + x, 0));
  const missing = await loadWorldCover({lat: 0, lon: 0}, {fetchTile: assert.fail});
  assert.equal(missing(0, 0), 0);
  assert.equal(missing.byteLength, 0);
});
