import test from 'node:test';import assert from 'node:assert/strict';
import {arcusAcceptanceCases,applyArcusAcceptanceCase} from '../src/aircraft/arcus/arcus-acceptance-cases.js';
test('render fixtures configure only public environment rendering, leaving weather storage and physics untouched',()=>{
 for(const name of Object.keys(arcusAcceptanceCases)){
  const calls=[],environment=Object.fromEntries(['setCloudComparisonMode','setTimeOfDay','setCloudCover','setCloudLayer','setHighCloudLayer'].map(k=>[k,(...a)=>calls.push([k,...a])]));
  const preset=applyArcusAcceptanceCase(environment,name,123);
  assert.equal(preset.renderOnly,true);assert.equal(calls.length,5);
  assert.deepEqual(calls[1],['setTimeOfDay',preset.hour,true,123]);
  assert(preset.base>1000);assert.equal(applyArcusAcceptanceCase(environment,'missing',123),null);
  assert.equal(applyArcusAcceptanceCase(environment,'toString',123),null);
 }
 assert(arcusAcceptanceCases.overcast.cover>.95);
});
