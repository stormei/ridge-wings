import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {inspectWeatherMip} from '../src/rendering/clouds/cloud-inspection.js';
import {varyCloudDistribution} from '../src/rendering/clouds/cloud-distribution.js';

test('mip diagnostic replaces only weather lookup LOD in both distribution paths and passes',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 try{
  for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
   for(const source of [material.fragmentShader,varyCloudDistribution(material.fragmentShader)]){
    const result=inspectWeatherMip(source);
    assert.notEqual(result,source);
    assert.equal(result.length,source.length-5);
    assert.ok(result.includes('localWeatherOffset),\n      0.0')||result.includes('localWeatherOffset,\n      0.0'));
    assert.equal((result.match(/textureLod\(/g)||[]).length,(source.match(/textureLod\(/g)||[]).length);
   }
  }
 }finally{effect.dispose();}
 assert.throws(()=>inspectWeatherMip('unexpected shader'),/anchor changed/);
});
