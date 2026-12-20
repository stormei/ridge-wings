import test from 'node:test';
import assert from 'node:assert/strict';
import {presets,reviewState,viewURL} from '../src/ui/scenery-review/presets.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';
import {BJORLI_VEGETATION_EXCLUSIONS as mapped} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {bankMask} from '../src/rendering/babylon/bjorli-banks.js';

test('M12 inspection points retain their coordinates, switches and site anchors',()=>{
 for(const key of ['village','shore','river','grove','verge','marsh']){
  const link=new URL('https://example.test/?sceneryreview='+key+'&scenery12=0&forestRealism=0');
  const state=reviewState(link.searchParams);
  assert.equal(state.preset,key);
  const saved=viewURL(link.href,state);
  assert.deepEqual(reviewState(saved.searchParams),state);
  assert.equal(saved.searchParams.get('scenery12'),'0');
  assert.equal(saved.searchParams.get('forestRealism'),'0');
 }
 const {shore,river,village}=presets;
 const lake=createWaterBoundaryIndex(LESJASKOGSVATNET_WATER);
 assert.equal(lake(shore.x,shore.z),true);
 assert.equal(lake(shore.x,shore.z-150),false);
 assert.ok(mapped.structures.filter(([x,z])=>Math.hypot(x-village.x,z-village.z)<130).length>=5);
 const water=bankMask(new Uint8Array(800*800*4),800,800);
 const riverCell=Math.floor((river.z+1600)/4)*800+Math.floor((river.x+1600)/4);
 assert.ok(water[2*riverCell+1]>127);
});
