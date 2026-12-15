import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {varyCloudDistribution,varyCloudClusters} from '../src/rendering/clouds/cloud-distribution.js';
import {injectConditionCoverage} from '../src/rendering/clouds/condition-clouds.js';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';

test('distribution changes only weather lookup, consistently in visible and shadow passes',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera()),field=createThermalCloudField();
 try{
  for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
   const native=material.fragmentShader;
   for(const prepare of [injectConditionCoverage,s=>field.injectSoaring(s)]){
    const original=prepare(native),result=varyCloudDistribution(original);
    assert.equal(result,varyCloudDistribution(original),'deterministic');
    assert.equal((result.match(/textureLod\(/g)||[]).length,(original.match(/textureLod\(/g)||[]).length,'no extra texture sampling');
    assert.ok(result.includes('distributedWeatherUv(uv * localWeatherRepeat + localWeatherOffset)'));
    assert.ok(result.includes('localWeather *= shadowLayerMask'));
    const restored=result.replace(/\nvec2 distributedWeatherUv[\s\S]*?\n}\nWeatherSample sampleWeather\(/,'WeatherSample sampleWeather(')
     .replace('distributedWeatherUv(uv * localWeatherRepeat + localWeatherOffset),','uv * localWeatherRepeat + localWeatherOffset,');
    assert.equal(restored,original,'coverage, height, erosion and lighting unchanged');
   }
   assert.equal(material.fragmentShader,native,'reference is not mutated');
  }
 }finally{field.dispose();effect.dispose();}
});
test('shader layout changes fail explicitly rather than silently dropping the correction',()=>{
 assert.throws(()=>varyCloudDistribution('void main() {}'),/anchors changed/);
});
test('regional clusters preserve native shaping and use the same advected envelope in both passes',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 try{
  for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
   const native=material.fragmentShader;
   const result=varyCloudClusters(varyCloudDistribution(injectConditionCoverage(native)));
   assert.ok(result.includes('uniform float cloudClusterStrength;'));
   assert.ok(result.includes('(uv*localWeatherRepeat+localWeatherOffset)*3.0'));
   assert.ok(result.includes('localWeather.rg=clamp('));
   assert.ok(result.includes('mix(1.0,clusterEnvelope,cloudClusterStrength)'));
   assert.ok(result.includes('localWeather *= shadowLayerMask;'));
   assert.ok(result.indexOf('float clusterEnvelope=')>result.indexOf('#endif // SHADOW'),'visible pass also receives regional modulation');
   assert.equal((result.match(/textureLod\(/g)||[]).length,(native.match(/textureLod\(/g)||[]).length);
   assert.equal(material.fragmentShader,native);
  }
 }finally{effect.dispose();}
 assert.throws(()=>varyCloudClusters('invalid'),/anchors changed/);
});
