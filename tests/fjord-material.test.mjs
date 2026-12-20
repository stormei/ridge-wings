import test from 'node:test';
import assert from 'node:assert/strict';
import {marineSite} from '../src/rendering/babylon/moldefjord.js';
import {fjordSeeds} from '../src/rendering/babylon/fjord-spectrum.js';
import {createFjordSpectrum} from '../src/scenery/water/LabWaveField.js';
import {createShortSpectrumSeed} from '../src/scenery/water/summer/short-spectrum.js';
import {resolveWaterSelection} from '../src/scenery/water/WaterTuning.ts';

test('Marine material is confined to unbounded coastal water',()=>{
 assert.ok(marineSite({icao:'ENML',elevationM:3}));
 for(const site of [{elevationM:574},{elevationM:3,waterElevationM:0},
  {elevationM:3,waterPolygon:{}},{elevationM:3,waterPolygons:[{}]}]){
  assert.equal(marineSite(site),false);
 }
});

for(const mode of ['fjord-tuned','summer']){
 test(mode+' uses the WebGL metre domains, seeds and directional spread',()=>{
  const {tuning}=resolveWaterSelection(mode,null,[]);
  const fields=fjordSeeds(tuning);
  assert.deepEqual(fields.map(f=>[f.size,f.domain]),[[128,16],[128,60],[64,.75]]);
  for(const [i,seed] of [7139,8070].entries()){
   assert.deepEqual(fields[i].data,createFjordSpectrum(128,fields[i].domain,seed+65537*Math.round(tuning.waveSeed),tuning));
  }
  assert.deepEqual(fields[2].data,createShortSpectrumSeed().data);
  for(const field of fields)assert.ok(field.full.every(v=>Number.isFinite(v)&&v>0));
 });
}
