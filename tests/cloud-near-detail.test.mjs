import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {improveNearbyClouds,improveCloudMacroShape,improveCloudErosion} from '../src/rendering/clouds/cloud-near-detail.js';
import {shadowMarchWGSL} from '../src/rendering/babylon/cloud-shadow.js';
import {cloudFieldWGSL,mediaWGSL,cloudMarchWGSL} from '../src/rendering/babylon/clouds-wgsl.js';
import {createCloudProfile,smoothActivity} from '../src/rendering/babylon/takram.js';
import {DataUtils} from 'three';

test('WebGPU camera and secondary rays each have a fixed cost ceiling',()=>{
 assert.match(cloudMarchWGSL,/i<count/);
 assert.match(cloudMarchWGSL,/clamp\(floor\(mix\(budget\+1\.,1\.,mip\)-j\),0\.,budget\)/);
 assert.match(cloudMarchWGSL,/transmittance<=1.-stop/);
 assert.match(cloudMarchWGSL,/depthM\+=transmittance\*distanceM/);
});

test('Takram native cumulus channels keep their distinct heights and erosion',()=>{
 const profile=createCloudProfile();
 const [shallow,tall,cirrus]=profile({base:1500,depth:1000,highBase:6600,highCover:.21,midCover:0});
 assert.deepEqual([shallow.channel,tall.channel,cirrus.channel],['r','g','b']);
 assert.deepEqual([shallow.height,tall.height],[550,1000]);
 assert.deepEqual([shallow.shapeDetailAmount,tall.shapeDetailAmount,cirrus.shapeDetailAmount],[1,1,0]);
 assert.match(cloudFieldWGSL,/q\*0.0003/);
 assert.match(cloudMarchWGSL,/warped\*0.006/);
});

test('reference GLSL near cloud patch matches the installed Takram shader',()=>{
  const effect=new CloudsEffect(new PerspectiveCamera());
  const source=effect.cloudsPass.currentMaterial.fragmentShader;
  const patched=improveNearbyClouds(improveCloudErosion(improveCloudMacroShape(source)));
  assert.equal(patched.match(/in vec3 vCameraPosition;/g).length,1);
  assert.match(cloudMarchWGSL,/aerialCloud\(total\/max\(opacity,0.0001\)/);
  assert.match(cloudMarchWGSL,/10\.\*max\(vec3f\(0\.\),spectral\)/);
  assert.doesNotMatch(cloudMarchWGSL,/develop\(|agx\(/);
  assert.ok(!patched.includes('lightResponse'));
  assert.equal(patched.split('stepSize = min(maxStepSize, stepSize * perspectiveStepScale);').length,4);
  assert.equal(patched.split('stepSize *= perspectiveStepScale;').length,2);
  assert.ok(!patched.includes('coherentAlpha'));
  assert.ok(patched.includes('smoothstep(0.5, 1.5, mipLevel)'));
  assert.ok(patched.includes('vec4(1.0)), detailWeight)'));
  assert.ok(!patched.includes('density * 2.0'));
  assert.ok(!patched.includes('mipLevel * 0.5 + (jitter - 0.5)'));
  // No change to density, ray budget, sun scattering, or horizon coverage.
  for(const token of ['maxIterationCount','texture(','rayDistance +=','distanceCoverage'])
    assert.equal(patched.split(token).length,source.split(token).length);
});

test('nearby empty skips are bounded and cloud entry is refined only once',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const source=improveNearbyClouds(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(source.includes('!refiningCloudEntry && previousEmptyStep > minStepSize * 1.5'));
 assert.ok(source.includes('previousEmptyStep = refiningCloudEntry ? 0.0 : skipDistance'));
 assert.ok(source.includes('refiningCloudEntry ? minStepSize'));
 assert.ok(source.includes('mix(minStepSize * 1.5, maxStepSize'));
 assert.equal(source.split('texture(').length,effect.cloudsPass.currentMaterial.fragmentShader.split('texture(').length);
});

test('macro shape is identical in cloud and shadow materials and reuses noise',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const source=material.fragmentShader,patched=improveCloudMacroShape(source);
  assert.ok(patched.includes('float macroBody=smoothstep(0.18,0.78,shape)'));
  assert.ok(patched.includes('density.xy*=envelope.xy'));
  assert.equal(patched.split('texture(').length,source.split('texture(').length);
 }
});

test('visible and shadow erosion share continuous, non-inflating density',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const patched=improveCloudErosion(material.fragmentShader);
  assert.ok(patched.includes('remapClamped(density, modifier * 0.22, vec4(1.0))'));
  assert.ok(!patched.includes('density * 2.0'));
  assert.ok(!patched.includes('jitter - 0.5'));
 }
 // For any nonnegative threshold, erosion cannot add density.
 for(let d=0;d<=1;d+=.01)for(let m=0;m<=.22;m+=.01){
  const eroded=Math.max(0,Math.min(1,(d-m)/(1-m)));
  assert.ok(eroded<=d+1e-12);
 }
});

test('unknown upstream shader fails visibly instead of silently dropping improvements',()=>{
  assert.throws(()=>improveNearbyClouds('changed library shader'),/anchor changed/);
});

test('coverage geometry is independent of screen derivatives in view and shadows',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const patched=improveCloudMacroShape(material.fragmentShader);
  assert.match(patched,/uv \* localWeatherRepeat \+ localWeatherOffset,\s+0\.0/);
  assert.doesNotMatch(patched,/uv \* localWeatherRepeat \+ localWeatherOffset,\s+mipLevel/);
 }
 const source=improveNearbyClouds(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(source.includes('(rayNearFar.x + rayDistance) / 12000.0'));
 assert.ok(!source.includes('rayStartTexelsPerPixel + rayDistance'));
});

test('thermal preference uses a 900 m cross before both view and shadow sampling',()=>{
 const signal=new Uint16Array(21*21*2),result=new Uint8Array(21*21);
 const centre=10*21+10;
 signal[centre*2]=DataUtils.toHalfFloat(1);
 smoothActivity(signal,21,21,2100,result);
 assert.equal(result[centre],102);
 for(const offset of [9,-9,9*21,-9*21])assert.equal(result[centre+offset],38);
 assert.equal(result[centre+1],0);
 assert.equal(result.reduce((a,b)=>a+b,0),254);
 assert.match(shadowMarchWGSL,/media\(origin/);
 assert.match(mediaWGSL,/thermalBias\(p.xz/);
});

test('primary steps are bounded by the quality preset and never cross a deck exit',()=>{
 assert.match(cloudMarchWGSL,/min\(end-dist,stepSize\)/);
 assert.match(cloudMarchWGSL,/stepSize=min\(spec.y,stepSize\*spec.z\)/);
 assert.match(cloudMarchWGSL,/skip=select\(stepSize,mix\(stepSize,spec.y,min\(1.,mip\)\),volume.y<0.\)/);
 assert.match(cloudMarchWGSL,/dist=min\(end,dist\+skip\)/);
 assert.match(cloudMarchWGSL,/exits>vec4f\(dist\)/);
 assert.match(cloudMarchWGSL,/dist>=limit/);
});

test('the Takram footprint controls empty-space skipping without dropping eroded detail',()=>{
 assert.match(cloudMarchWGSL,/let scale=uniforms.blockSize/);
 assert.match(cloudMarchWGSL,/startTexels=pow\(max\(1.,footprint\),.5\*fade\/scale\)/);
 assert.match(cloudMarchWGSL,/mip=log2\(startTexels\+max\(0.,distanceM-first\)\*1e-5\)/);
 assert.match(cloudMarchWGSL,/media\(p,detail,curlMip,threshold\)/);
 assert.match(shadowMarchWGSL,/media\(origin\+d\*dist,1\.,curlMip,layer\.w\)/);
 assert.match(mediaWGSL,/if\(all\(body<=vec4f\(minDensity\)\)\)\{return vec2f\(0.,-1.\);\}/);
});
