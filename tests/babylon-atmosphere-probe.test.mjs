import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
// Captured from the 0.19.1 zenith irradiance probe and direct sun sampler
// at e33ba1fc, without altitude correction. Ordered by height then angle.
// Each row stores sky RGB followed by direct RGB in linear space.
import samples from './fixtures/babylon-atmosphere-probe.json' with {type:'json'};
import {referenceLayers} from './fixtures/cloud-reference.js';
import {createSkyProbe} from '../src/rendering/babylon/atmosphere-probe.js';
import {createCloudProfile} from '../src/rendering/babylon/cloud-profile.js';
import {applyConditionCloudLayers} from '../src/rendering/clouds/condition-clouds.js';

test('flight sunlight and sky irradiance agree with the original local zenith probe',async t=>{
  const read=async name=>new Uint8Array(await readFile(new URL(
    '../src/rendering/babylon/fields/'+name+'.bin',import.meta.url))).buffer;
  const assets={irradiance:await read('irradiance'),transmittance:await read('transmittance')};
  const flight=createSkyProbe(assets);
  t.after(()=>flight.dispose());
  let cursor=0;
  for(const height of [-50,0,583,3900,12000,60000,65000]){
    for(const degrees of [-12,-1,0,3,45,90]){
      const angle=degrees*Math.PI/180,sun=new Vector3(Math.cos(angle),Math.sin(angle),0);
      const actual=flight.sample(sun,height),expected=samples[cursor++];
      [...actual.sky.asArray(),...actual.direct.asArray()].forEach((v,i)=>{
        assert.ok(Math.abs(v-expected[i])<1e-8,`${height} m / ${degrees} degrees / channel ${i}`);
      });
    }
  }
  assert.equal(cursor,samples.length);
});

test('flight cloud profile retains native optical parameters across weather changes',()=>{
  const profile=createCloudProfile(),reference={cloudLayers:referenceLayers()};
  for(const [depth,highCover,midCover] of [[900,.2,0],[0,0,.4],[35,.1,0]]){
    const settings={base:1450,depth,highBase:7100,highCover,midCover};
    applyConditionCloudLayers(reference,referenceLayers(),{
      ...settings,elevation:0,highCoverage:highCover,midCoverage:midCover
    });
    const layers=profile(settings);
    layers.forEach((layer,i)=>{
      const original=reference.cloudLayers[i];
      for(const key of Object.keys(layer)){
        if(key==='densityProfile')assert.deepEqual(layer[key],{...original[key]});
        else assert.equal(layer[key],original[key],key);
      }
    });
  }
});
