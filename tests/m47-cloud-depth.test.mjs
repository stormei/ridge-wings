import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cloudDepthLightFor} from '../src/rendering/babylon/soaring-daylight.js';

test('cloud detail and airlight share the Bjorli camera profile',()=>{
 for(const camera of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+camera;
  assert.ok(cloudDepthLightFor(url));
  for(const key of ['cloudDepthLight','cloudFine','cloudSilhouette','scenery47','valleyAir']){
   assert.ok(!cloudDepthLightFor(url+'&'+key+'=0'));
  }
 }
 assert.ok(!cloudDepthLightFor('?location=molde'));
});

function variant(enabled){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&cloudDepthLight=${enabled}'};
  const {cloudMarchSources}=await import('./clouds-wgsl.js');
  const {solarAtmosphereWGSL, sunSource}=await import('./atmosphere-wgsl.js');
  const {aerialShader}=await import('./aerial-perspective.js');
  const {mountainSunlight}=await import('./daylight-balance.js');
  const lighting=[];
  for(const cinematic of [false,true])for(const visibility of [12,100])for(const direct of [.15,1]){
   const sun={intensity:direct,diffuse:{r:1,g:1,b:1}};
   const fill={intensity:1,diffuse:{r:1,g:1,b:1}};
   mountainSunlight(sun,fill,.75,direct,1,visibility,cinematic,{});
   lighting.push([sun.intensity,fill.intensity]);
  }
  console.log(JSON.stringify({lighting,solar:solarAtmosphereWGSL,sun:sunSource(true),
   air:aerialShader(false,true),clouds:[0,1,2,3].map(i=>cloudMarchSources(i))}));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:2000000}));
}

test('broken clouds gain finer relief without extra shader reads or a change to direct horizontal power plus sky fill',()=>{
 const before=variant(0),after=variant(1);
 const budget=s=>s.match(/texture\w+\(\w+|\bfor\s*\(|uniform \w+/g);
 assert.equal(before.sun,after.sun);
 for(const key of ['solar','air']){
  assert.notEqual(before[key],after[key]);
  assert.deepEqual(budget(before[key]),budget(after[key]));
 }
 for(const [i,tier] of after.clouds.entries()){
  for(const [key,source] of Object.entries(tier)){
   assert.deepEqual(budget(source),budget(before.clouds[i][key]));
   assert.ok(source.includes(tier.mediaWGSL));
  }
  assert.equal(tier.mediaWGSL.match(/textureSampleLevel\(detailVolume,/g).length,1);
  assert.match(tier.mediaWGSL,/select\(nativeUV,puffUV,all\(density.zw<=vec2f\(0.\)\)\)/);
  assert.notEqual(tier.mediaWGSL,before.clouds[i].mediaWGSL);
 }
 for(const [i,[beam,fill]] of after.lighting.entries()){
  const [oldBeam,oldFill]=before.lighting[i];
  assert.ok(fill>0&&Math.abs(.75*(beam-oldBeam)+fill-oldFill)<1e-10);
  if(i%4===3)assert.ok(beam>oldBeam);
  else assert.deepEqual(after.lighting[i],before.lighting[i]);
 }
});
