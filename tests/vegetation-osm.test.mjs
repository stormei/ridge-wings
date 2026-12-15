import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {deflateSync} from 'node:zlib';
import {CELL_M, EXCLUSION_SITES, loadOsmExclusion, SIDE} from '../src/scenery/vegetation/osm-exclusion.js';
import {readRasterTile} from '../src/scenery/vegetation/raster-tile.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {createHabitat, STRIDE} from '../src/scenery/vegetation/habitat.js';

const raw = path => readFile(new URL('../public' + path, import.meta.url));
const fetchTile = async path => new Response(await raw(path));
const sampleFor = icao => loadOsmExclusion({icao}, {fetchTile});

test('OSM runway centres and Åndalsnes overlay use verified local two-metre tiles', async () => {
  for (const [icao, origin] of Object.entries(EXCLUSION_SITES)) {
    const stem = '/vegetation/osm/' + icao;
    const info = JSON.parse(await raw(stem + '.json'));
    assert.equal(createHash('sha256').update(await raw(stem + '.bin')).digest('hex'), info.sha256);
    assert.deepEqual([info.lat, info.lon], origin);
    assert.equal(info.cellM, CELL_M);
    assert.equal(info.side, SIDE);
    assert.ok(info.checkedVertices > 0);
    const excluded = await sampleFor(icao);
    assert.equal(excluded.byteLength, SIDE * SIDE / 8);
    assert.equal(excluded(0, 0), true, icao);
    assert.equal(excluded(3000, 0), false);
    assert.equal(excluded(0, -3001), false);
  }
  const other = await loadOsmExclusion({icao: 'ENLB'}, {fetchTile: assert.fail});
  assert.equal(other(0, 0), false);
});

test('Oppdal airport, highway, building, water and field controls are excluded', async () => {
  const excluded = await sampleFor('ENOP');
  // Rounded local vertices from the bounded OSM snapshot.
  for (const [way, x, z] of [
    [7997364, 179, -63], [79485075, 137, 4], [79485089, 198, -10],
    [23010013, 1506, -555], [79485072, 194, 54], [81032156, -1530, 1552], [81032160, 2087, 152],
  ]) assert.equal(excluded(x, z), true, 'OSM way ' + way);
});

test('Voss farmland multipolygon 2840746 retains its interior hole', async () => {
  const excluded = await sampleFor('ENBM');
  assert.ok(excluded(-2735, 500));
  assert.equal(excluded(-2695, 500), false);
  assert.ok(excluded(-2655, 500));
});

test('Raster reader rejects overlong and incomplete streams', async () => {
  const fetchFour = async () => new Response(deflateSync(new Uint8Array([1, 2, 3, 4])));
  await assert.rejects(readRasterTile('test', 3, undefined, fetchFour), /oversized/);
  await assert.rejects(readRasterTile('test', 5, undefined, fetchFour), /incomplete/);
});

test('Packed procedural stems stay within native woodland or scrub and outside local OSM masks', async () => {
  // Isolate the two data layers from all elevation, runway and imagery vetoes.
  for (const [icao, [lat, lon]] of Object.entries(EXCLUSION_SITES)) {
    const location = {icao, lat, lon, elevationM: 0};
    const isExcluded = await sampleFor(icao);
    const worldCover = await loadWorldCover(location, {fetchTile});
    const habitat = createHabitat({location, isExcluded, worldCover, sampleHeight: () => 0, settings: {species: 'auto'}});
    let placed = 0;
    for (let tx = -11; tx <= 10; tx++) for (let tz = -11; tz <= 10; tz++) {
      const tile = {tx, tz, mappedRejected: 0, classifierRejected: 0};
      const work = habitat.generate(tile, 512);
      while (!work.next().done) { /* finish this tile */ }
      for (let i = 0; i < tile.data.length; i += STRIDE) {
        const x = tile.data[i], z = tile.data[i + 2], code = worldCover(x, z);
        assert.ok(code === 10 || code === 20, icao);
        assert.equal(isExcluded(x, z), false, icao);
        placed++;
      }
    }
    assert.ok(placed > 0, icao);
  }
});
