import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {createCloudProfile} from '../src/rendering/babylon/takram.js';
import {gameplayCloudResolution} from '../src/rendering/clouds/gameplay-cloud-budget.js';
import {cloudMarchWGSL} from '../src/rendering/babylon/clouds-wgsl.js';
import {applyGameplayCloudProfile} from '../src/rendering/clouds/gameplay-cloud-profile.js';
import {improveNearbyClouds,stabilizeCloudWeather} from '../src/rendering/clouds/cloud-near-detail.js';
const settings={elevation:3,base:1600,depth:1450,activity:1,highActivity:1,highBase:6500,highCoverage:.2};
test('middle-only sky renders independently and sparse high clouds retain optical density',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 applyGameplayCloudProfile(effect,{...settings,activity:0,midCoverage:.5,highCoverage:0});
 assert.equal(effect.cloudLayers[0].densityScale,0);
 assert.equal(effect.cloudLayers[1].altitude,3503);
 assert.equal(effect.cloudLayers[1].height,650);
 assert.ok(effect.cloudLayers[1].densityScale>0);
 assert.equal(effect.cloudLayers[2].densityScale,0);
 applyGameplayCloudProfile(effect,{...settings,highCoverage:.02,highActivity:.15625});
 assert.equal(effect.cloudLayers[2].densityScale,.003);
 assert.equal(effect.cloudLayers[1].height,0);
 effect.dispose();
});
test('zero and shallow convective layers are not inflated by the renderer',()=>{
 const profile=createCloudProfile();
 for(const depth of [0,50,75,825]){
  const layers=profile({...settings,depth,highCover:.2,midCover:0});
  assert.equal(layers[1].height,Math.max(.001,depth));
  assert.equal(layers[0].densityScale,depth===0?0:.2);
  assert.equal(layers[1].densityScale,depth===0?0:.2);
  assert.equal(layers[2].densityScale,.003);
 }
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const depth of [0,50,75,825]){
  applyGameplayCloudProfile(effect,{...settings,depth});
  assert.equal(effect.cloudLayers[0].height,depth);
  assert.equal(effect.cloudLayers[0].densityScale,depth>0?.2:0);
  assert.ok(effect.cloudLayers[2].densityScale>0); // Independent upper layer.
 }
 effect.dispose();
});
test('cover slider refreshes layer density as well as visibility',()=>{
 const profile=createCloudProfile();
 for(const cover of [.3,0,.25,0,.7]){
  const layers=profile({...settings,highCover:cover,midCover:cover});
  assert.equal(layers[2].densityScale,cover>0?.003:0);
  assert.equal(layers[3].height,cover>0?650:0);
 }
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const activity of [1,0,1,0,1]){
  applyGameplayCloudProfile(effect,{...settings,activity});
  assert.equal(effect.cloudLayers[0].densityScale,.2*activity);
 }
 effect.dispose();
});
test('WebGPU cloud pass supports distinct resolution levels with matched colour and distance',()=>{
 const scales=['low','medium','high','cinematic'].map(gameplayCloudResolution);
 assert.deepEqual(scales,[.34,.5,.68,.92]);
 assert.match(cloudMarchWGSL,/fragData0=vec4f\(color,1.0\)\*opacity/);
 assert.match(cloudMarchWGSL,/fragData1=vec4f\(meanDepth,velocity,lengthM/);
});
test('native cumulus has one body and preserves selected base and depth',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 applyGameplayCloudProfile(effect,settings);
 const [body,disabled,high]=effect.cloudLayers;
 assert.equal(body.altitude,1603);assert.equal(body.height,1450);
 assert.equal(body.densityProfile.linearTerm,.75);
 assert.equal(body.densityProfile.constantTerm,.25);
 assert.equal(disabled.height,0);assert.equal(disabled.densityScale,0);
 assert.equal(high.altitude,6503);assert.equal(high.shapeDetailAmount,0);
 assert.equal(effect.localWeatherRepeat.x,100);
 assert.equal(effect.localWeatherRepeat.y,100);
 assert.equal(effect.shapeRepeat.x,.0003);
 assert.equal(effect.shapeDetailRepeat.x,.006);
 assert.equal(body.shapeDetailAmount,1);
 assert.equal(body.coverageFilterWidth,.6);
 assert.equal(body.weatherExponent,.65);
 applyGameplayCloudProfile(effect,{...settings,activity:0,highActivity:0});
 assert.equal(body.densityScale,0);assert.equal(high.densityScale,0);
});
test('view and shadow retain upstream density and erosion, with fixed weather coordinates',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const shader=stabilizeCloudWeather(material.fragmentShader);
  assert.ok(shader.includes('density * 2.0'));
  assert.ok(!shader.includes('macroBody'));
  assert.ok(shader.includes('localWeatherOffset,\n      0.0'));
 }
 const view=improveNearbyClouds(stabilizeCloudWeather(effect.cloudsPass.currentMaterial.fragmentShader));
 assert.ok(view.includes('refiningCloudEntry'));
 assert.ok(view.includes('density * 2.0'));
});
