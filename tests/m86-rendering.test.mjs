import test from 'node:test';
import assert from 'node:assert/strict';
import {flightPolicy} from '../src/rendering/babylon/flight-policy.js';
import {canRetainTerrain} from '../src/scenery/terrain/terrain-residency.js';
import {withMoldeImageryTile} from '../src/scenery/swiss-scenery.js';

test('resolved aircraft determines the flight policy across departures and launch modes', () => {
  const expected = flightPolicy('as33me', new URLSearchParams());
  assert.ok(expected.nativeSubmissionEnabled && expected.paceMe && expected.indirect && expected.streaming);
  for (const location of ['bjorli','molde','vaga','schanis','wasserkuppe','aubenasson',
    'oppdal','voss','frya','sisteron','omarama','starmoen']) {
    for (const mode of ['home','companions','paved','final','cold','explore','route']) {
      assert.deepEqual(flightPolicy('as33me', new URLSearchParams({location,mode})), expected);
    }
  }
});

test('aircraft-specific work, standalone tools and comparison switches stay isolated', () => {
  const query = new URLSearchParams('location=bjorli&aircraft=as33me');
  const other = flightPolicy('discus2c', query);
  assert.ok(other.resident && other.uniformCache && other.streaming && other.paceTransitions);
  assert.equal(other.nativeDeckEnabled, false);
  assert.equal(flightPolicy(null, query).resident, false);
  const control = flightPolicy('as33me', new URLSearchParams('m76=0&m78=0&m81=0&terrainstream=0'));
  assert.ok(control.nativeDeckEnabled);
  assert.ok(!control.indirect && !control.nativeSubmissionEnabled && !control.optimizeMe);
  assert.ok(!control.paceTransitions && !control.streaming);
});

test('resident grids require compatible geography, topology and shore alpha', () => {
  const mesh = () => ({geometry:{index:{count:24},userData:{}},material:{userData:{}}});
  const lod = {mesh:mesh(),segments:2}, next = mesh();
  assert.ok(canRetainTerrain(lod,lod,next,true));
  assert.equal(canRetainTerrain(lod,lod,next,false),false);
  next.geometry.index.count = 21;
  assert.equal(canRetainTerrain(lod,lod,next,true),false);
  next.geometry.index.count = 24;
  next.material.userData.groundScans = {};
  assert.equal(canRetainTerrain(lod,lod,next,true),false);
  lod.mesh.material.userData.groundScans = next.material.userData.groundScans;
  assert.ok(canRetainTerrain(lod,lod,next,true));
  next.material.userData.siteFrame = {};
  assert.equal(canRetainTerrain(lod,lod,next,true),false);
});

test('Molde parent imagery remains borrowed until the crop completes', async () => {
  let attempts = 0, borrowed = false;
  const readTile = async (url,read) => {
    if (++attempts === 1) throw Object.assign(new Error(url),{status:404});
    borrowed = true;
    try { return await read('parent'); } finally { borrowed = false; }
  };
  await withMoldeImageryTile(readTile,16,101,200,async tile => {
    await Promise.resolve();
    assert.equal(borrowed,true);
    assert.deepEqual(tile,{image:'parent',column:1,row:0,scale:2});
  });
  assert.equal(borrowed,false);
  assert.equal(attempts,2);
});
