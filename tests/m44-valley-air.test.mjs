import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {valleyAirFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {warmBeam} from '../src/rendering/babylon/daylight-balance.js';

test('valley air follows both Bjorli cameras and retains the opening M44 control',()=>{
 for(const view of ['','&sceneryreview=explorer','&atmosphere=cinematic']){
  const base='?location=bjorli'+view;
  assert.ok(valleyAirFor(base));
  for(const opt of ['valleyAir=0','scenery44=0','scenery43=0','vegetationeditor=1','watereditor=1']){
   assert.equal(valleyAirFor(base+'&'+opt),false);
  }
 }
 assert.equal(valleyAirFor('?location=molde'),false);
});

test('low-angle sunlight warms the diffuse and specular beam at constant luminance',()=>{
 const Y=c=>.2126*c.r+.7152*c.g+.0722*c.b;
 for(const up of [-.1,0,.06,.16,.42,.6,1])for(const direct of [0,.25,1]){
  const key=new Color3(.91,.83,.65),specular=key.clone(),before=key.clone();
  warmBeam(key,specular,up,direct);
  assert.ok(Math.abs(Y(key)-Y(before))<1e-10);
  assert.deepEqual(key,specular);
  if(up<=0||up>=.495||!direct)assert.deepEqual(key,before);
  else assert.ok(key.r>before.r&&key.b<before.b);
 }
});

test('aerial depth keeps the optical column, solar disc and texture reads intact',()=>{
 const shaders=flag=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&valleyAir=${flag}'};
  const {aerialShader}=await import('./aerial-perspective.js');
  const {solarAtmosphereWGSL,atmosphereWGSL,sunSource}=await import('./atmosphere-wgsl.js');
  console.log(JSON.stringify([aerialShader(false,true),solarAtmosphereWGSL,atmosphereWGSL,sunSource(true)]));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url)}));
 const a=shaders(0),b=shaders(1);
 assert.deepEqual(a.slice(2),b.slice(2));
 assert.equal(a[0].split('let glow=')[0],b[0].split('// The low sun illuminates')[0]);
 for(const i of [0,1]){
  assert.notEqual(a[i],b[i]);
  assert.deepEqual(a[i].match(/texture\w+\([^;]+;/g),b[i].match(/texture\w+\([^;]+;/g));
 }
 assert.match(b[0],/return mix\(terrainLight,horizon,haze\)/);
});
