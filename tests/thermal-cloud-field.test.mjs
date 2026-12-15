import test from 'node:test';
import assert from 'node:assert/strict';
import {createThermalCloudField,sourceCloudDepthFraction} from '../src/rendering/clouds/thermal-cloud-field.js';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera,DataUtils} from 'three';

test('combined soaring preserves native erosion, uses profile coverage and the condensation guide in both passes',()=>{
 const field=createThermalCloudField(),effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const shader=field.injectSoaring(material.fragmentShader);
  assert.ok(shader.includes('vec4 regionalCoverage=cloudLayerCoverage;'));
  assert.ok(shader.includes('0.90+0.20*clamp(activity,0.0,1.0)'));
  assert.ok(shader.includes('thermalCloudBounds.zw*900.0'));
  assert.ok(!shader.includes('mix(0.18,1.8'));
  assert.ok(!shader.includes('thermalCloudBounds.zw*250.0'));
  assert.ok(shader.includes('localWeather *= shadowLayerMask'));
  assert.ok(shader.includes('density = remapClamped(density * 2.0'));
  assert.ok(!shader.includes('lowCloudEnvelope'));
  assert.ok(!shader.includes('developedDepth'));
  assert.ok(shader.includes('max(maxLayerHeights-minLayerHeights,vec4(0.001))'));
 }
 field.dispose();effect.dispose();
});

test('native thermal coverage preserves weather and 3D shaping without footprint clipping',()=>{
 const field=createThermalCloudField(),effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const result=field.injectPlacement(material.fragmentShader);
  assert.ok(!result.includes('localWeather.xy*='));
  assert.ok(!result.includes('weather.density.xy*='));
  assert.ok(result.includes('vec4 factor = 1.0 - regionalCoverage * heightScale;'));
  assert.ok(result.includes('0.85+0.30*clamp(activity,0.0,1.0)'));
  assert.ok(result.includes('thermalCloudBounds.zw*900.0'));
  assert.ok(result.includes('localWeather *= shadowLayerMask'));
  assert.ok(result.includes('mix(localWeather, vec4(1.0), coverageFilterWidths)'));
  assert.ok(result.includes('vec4 heightScale = shapeAlteringFunction(weather.heightFraction, shapeAlteringBiases);'));
  assert.ok(result.includes('density = remapClamped(density, vec4(1.0 - shape) * shapeAmounts, vec4(1.0));'));
  assert.ok(result.includes('density = remapClamped(density * 2.0'));
  assert.ok(!result.includes('formedWeather'));
  assert.ok(!result.includes('lowCloudEnvelope'));
  assert.ok(!result.includes('developedDepth'));
 }
 field.dispose();effect.dispose();
});

test('physical cloud depth follows parcel ceiling without a visual minimum',()=>{
 assert.equal(sourceCloudDepthFraction({base:1375,cloudTop:1425},825),50/825);
 assert.equal(sourceCloudDepthFraction({base:1375,cloudTop:2200},825),1);
 assert.equal(sourceCloudDepthFraction({base:1375,cloudTop:2500},825),1);
 assert.equal(sourceCloudDepthFraction({base:1375,cloudTop:1200},825),0);
 assert.equal(sourceCloudDepthFraction({base:1375,cloudTop:2200},0),0);
 // Legacy lift ceiling equals base, not the cloud top: preserve that mode.
 assert.equal(sourceCloudDepthFraction({base:1600,top:1600,cloudDevelopment:1},825),1);
});

test('zero depth emits no condensation guide and thin caps encode their true depth',()=>{
 const field=createThermalCloudField({size:32,span:8000});
 const source={x:0,z:0,cloud:1,cloudRadius:800,base:1375,cloudTop:1425};
 assert.equal(field.update([source],{x:0,z:0},0),0);
 assert.equal(Math.max(...field.texture.image.data),0);
 field.update([source],{x:0,z:0},825);
 const data=field.texture.image.data;
 for(let i=0;i<data.length;i+=2)if(DataUtils.fromHalfFloat(data[i])>.1){
  assert.ok(Math.abs(DataUtils.fromHalfFloat(data[i+1])/DataUtils.fromHalfFloat(data[i])-50/825)<.001);
 }
 field.dispose();
});

test('thermal cloud mask rasterizes mature cells and clears blue thermals',()=>{
 const field=createThermalCloudField({size:32,span:8000});
 assert.equal(field.update([{x:0,z:0,radius:180,cloudRadius:800,cloud:1,cloudDevelopment:.8}],{x:0,z:0}),1);
 const pixels=field.texture.image.data;
 assert.ok(DataUtils.fromHalfFloat(Math.max(...pixels.filter((_,index)=>index%2===0)))>.86);
 assert.ok(DataUtils.fromHalfFloat(Math.max(...pixels.filter((_,index)=>index%2===1)))>.66);
 assert.equal(field.update([{x:0,z:0,cloud:0}],{x:0,z:0}),0);
 assert.equal(Math.max(...pixels),0);field.dispose();
});

test('preview is independent of guide; initialized empty field represents blue thermals',()=>{
 const field=createThermalCloudField();
 assert.equal(field.uniforms.thermalCloudEnabled.value,0);
 field.update([]);
 assert.equal(field.uniforms.thermalCloudEnabled.value,1);
 assert.equal(Math.max(...field.texture.image.data),0);
 field.dispose();
});
test('production view and shadow shaders blend physical formation into native weather',()=>{
 const field=createThermalCloudField();
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const output=field.inject(material.fragmentShader);
  assert.match(output,/localWeather \*= shadowLayerMask/);
  assert.ok(output.indexOf('localWeather.x=mix')<output.indexOf('vec4 factor ='));
  assert.ok(output.includes('localWeather.x=max(localWeather.x,localWeather.y);'));
  assert.ok(output.indexOf('localWeather.x=max')<output.indexOf('localWeather *= shadowLayerMask'));
  assert.ok(!output.includes('max(weather.density.x'));
  assert.ok(!output.includes('weather.density.x*=step'));
  assert.ok(output.includes('localWeather.x=mix(localWeather.x,formedWeather,formationWeight)'));
  assert.ok(output.includes('formedWeather*=shadowLayerMask.x'));
  assert.ok(output.includes('thermalGuide.g/max(thermalGuide.r,0.0001)'));
  assert.ok(output.includes('weather.heightFraction.x/developedDepth'));
  assert.ok(output.includes('(0.55+0.45*localWeather.x)'));
  assert.ok(output.includes('cloudLayerCoverage * heightScale'));
  assert.ok(!output.includes('1.0 - coverage * heightScale'));
  assert.ok(output.includes('max(layerDepth,vec4(0.001))'));
  assert.ok(output.includes('weather.density*=step(vec4(0.001),layerDepth)'));
  assert.ok(output.includes('sampleWeather(uv, height, mipLevel, position)'));
  assert.ok(!output.includes('sampleWeather(uv, height, mipLevel)'));
  assert.ok(output.includes('vec4 heightScale = shapeAlteringFunction(weather.heightFraction, shapeAlteringBiases);'));
  assert.ok(!output.includes('heightScale.x='));
  assert.ok(output.includes('density = remapClamped(density, vec4(1.0 - shape) * shapeAmounts, vec4(1.0));'));
  assert.ok(output.includes('density.x*=lowCloudEnvelope'));
  assert.ok(output.includes('if(cloudDiagnosticStage>1.5)'));
  assert.ok(output.includes('step(1.5,cloudDiagnosticStage)*thermalCloudEnabled'));
  assert.ok(output.indexOf('density.x*=lowCloudEnvelope')>output.indexOf('density = remapClamped(density * 2.0'));
  assert.ok(output.indexOf('density.x*=lowCloudEnvelope')<output.indexOf('// Apply the density profiles.'));
 }
 field.dispose();effect.dispose();
});
