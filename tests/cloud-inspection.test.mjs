import {cloudSource,shadowSource} from './fixtures/cloud-reference.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectWeatherMip} from '../src/rendering/clouds/cloud-inspection.js';
import {varyCloudDistribution} from '../src/rendering/clouds/cloud-distribution.js';

test('mip diagnostic replaces only weather lookup LOD in both distribution paths and passes',()=>{
  for(const fragment of [cloudSource,shadowSource]){
   for(const source of [fragment,varyCloudDistribution(fragment)]){
    const result=inspectWeatherMip(source);
    assert.notEqual(result,source);
    assert.equal(result.length,source.length-5);
    assert.ok(result.includes('localWeatherOffset),\n      0.0')||result.includes('localWeatherOffset,\n      0.0'));
    assert.equal((result.match(/textureLod\(/g)||[]).length,(source.match(/textureLod\(/g)||[]).length);
   }
  }

 assert.throws(()=>inspectWeatherMip('unexpected shader'),/anchor changed/);
});
