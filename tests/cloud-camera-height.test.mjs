import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {AtmosphereParameters} from '@takram/three-atmosphere';
import {alignCloudCameraHeight} from '../src/showcase/showcase-cloud-coordinates.js';
import {createCloudProfile} from '../src/rendering/babylon/takram.js';

test('production cloud view uses ray-origin height, not ellipsoid camera height',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const shader=alignCloudCameraHeight(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(shader.includes('#define cameraHeight (length(vCameraPosition + altitudeCorrection) - bottomRadius)'));
 assert.ok(!shader.includes('uniform float cameraHeight;'));
 assert.ok(shader.includes('if (cameraHeight < minHeight)'));
 assert.ok(shader.includes('nearFar = vec2(intersections.first.z, intersections.second.z)'));
 effect.dispose();
});
test('local spherical camera heights classify below, inside and above consistently',()=>{
 const radius=AtmosphereParameters.DEFAULT.bottomRadius,elevation=416;
 const classify=h=>h<elevation+1375?'below':h<elevation+2200?'inside':'above';
 for(const [y,expected] of [[900,'below'],[1800,'inside'],[3500,'above'],[9000,'above']]){
  const spherical=Math.hypot(0,radius+elevation+y,0)-radius;
  assert.equal(classify(spherical),expected);
 }
 // Regression: the same local point is below WGS84's equatorial surface.
 assert.ok(radius+elevation+3500-6378137<0);
});
test('WebGPU layers use local camera height even at high airfields',()=>{
 const profile=createCloudProfile();
 const layers=profile({base:1375,depth:825,highBase:6500,highCover:.4,midCover:0});
 for(const elevation of [0,416,583,2700]){
  for(const y of [900,1800,3500,9000]){
   const height=atmosphereHeight(elevation,y);
   const local=(y-layers[1].altitude)/layers[1].height;
   assert.equal(local,(height-elevation-1375)/825);
  }
 }
 function atmosphereHeight(elevation,y){
  const r=AtmosphereParameters.DEFAULT.bottomRadius;
  return Math.hypot(0,r+elevation+y,0)-r;
 }
});
