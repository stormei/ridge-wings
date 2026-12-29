import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Color,DataTexture,HalfFloatType,RGBAFormat,Vector3} from 'three';
import {AtmosphereParameters,SkyLightProbe,getSunLightColor} from '@takram/three-atmosphere';
import {CloudLayers} from '@takram/three-clouds';
import {createSkyProbe} from '../src/rendering/babylon/atmosphere-probe.js';
import {createCloudProfile} from '../src/rendering/babylon/cloud-profile.js';
import {applyConditionCloudLayers} from '../src/rendering/clouds/condition-clouds.js';

test('flight sunlight and sky irradiance agree with the original local zenith probe',async t=>{
  const read=async name=>new Uint8Array(await readFile(new URL(
    '../node_modules/@takram/three-atmosphere/assets/'+name+'.bin',import.meta.url))).buffer;
  const assets={irradiance:await read('irradiance'),transmittance:await read('transmittance')};
  const table=(buffer,w,h)=>new DataTexture(new Uint16Array(buffer),w,h,RGBAFormat,HalfFloatType);
  const irradiance=table(assets.irradiance,64,16),transmission=table(assets.transmittance,256,64);
  const reference=new SkyLightProbe({irradianceTexture:irradiance,correctAltitude:false});
  const flight=createSkyProbe(assets);
  t.after(()=>{flight.dispose();irradiance.dispose();transmission.dispose();});
  for(const height of [-50,0,583,3900,12000,60000,65000]){
    for(const degrees of [-12,-1,0,3,45,90]){
      const angle=degrees*Math.PI/180,sun=new Vector3(Math.cos(angle),Math.sin(angle),0);
      reference.position.set(0,AtmosphereParameters.DEFAULT.bottomRadius+Math.max(0,height),0);
      reference.sunDirection.copy(sun);
      reference.update();
      const sky=reference.sh.getIrradianceAt(new Vector3(0,1,0),new Vector3());
      const direct=getSunLightColor(transmission,reference.position,sun,new Color(),{correctAltitude:false});
      const actual=flight.sample(sun,height);
      const expected=[...sky.toArray(),...direct.toArray()];
      [...actual.sky.asArray(),...actual.direct.asArray()].forEach((v,i)=>{
        assert.ok(Math.abs(v-expected[i])<1e-8,`${height} m / ${degrees} degrees / channel ${i}`);
      });
    }
  }
});

test('flight cloud profile retains native optical parameters across weather changes',()=>{
  const profile=createCloudProfile(),reference={cloudLayers:CloudLayers.DEFAULT.clone()};
  for(const [depth,highCover,midCover] of [[900,.2,0],[0,0,.4],[35,.1,0]]){
    const settings={base:1450,depth,highBase:7100,highCover,midCover};
    applyConditionCloudLayers(reference,CloudLayers.DEFAULT,{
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
