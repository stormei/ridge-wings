import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const data = new URL('../public/scenery/m14/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', data)));
function tile(key) {
  return JSON.parse(gunzipSync(readFileSync(new URL(key + '.json.gz', data))));
}

test('M14 NVE import includes mapped ponds, islands and stream centre lines at ENLB', () => {
  const {lakes, rivers} = tile('0_0');
  assert.ok(lakes.length > 50 && rivers.length > 300);
  assert.ok(lakes.some(l => l.estimated && Number.isFinite(l.elevation)));
  assert.ok(lakes.some(l => !l.estimated && Number.isFinite(l.elevation)));
  assert.ok(lakes.some(l => l.polygons.some(p => p.holes.length)));
  assert.ok(lakes.every(l => !l.id.startsWith('L119-')), 'primary lake already exists');
  assert.ok(rivers.some(r => r.width >= 12));
  assert.ok(rivers.every(r => r.width > 0 && r.points.length >= 2));
});

test('NVE import keeps identical full features on adjacent sides of an ENLB tile boundary', () => {
  const a = tile('0_0'), b = tile('0_-1');
  for (const layer of ['lakes', 'rivers']) {
    const index = new Map(b[layer].map(o => [o.id, o]));
    assert.equal(index.size, b[layer].length);
    const shared = a[layer].filter(o => index.has(o.id));
    assert.ok(shared.length, layer);
    for (const o of shared) assert.deepEqual(o, index.get(o.id));
  }
});

test('M14 hydrography manifest covers at least a 200 km outbound flight on each axis', () => {
  const keys = new Set(manifest.tiles);
  assert.equal(keys.size, manifest.tiles.length);
  assert.equal(manifest.span, 20000);
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) assert.ok(keys.has(x + '_' + z));
  }
  assert.ok(manifest.counts.small > 10000);
  assert.equal(manifest.counts.unknown, 0);
});
