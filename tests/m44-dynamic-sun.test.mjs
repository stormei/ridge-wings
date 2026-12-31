import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {dynamicSunFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {cloudLightColour,deckExposure,mountainSunlight} from '../src/rendering/babylon/daylight-balance.js';
import {smoothSunWeight} from '../src/rendering/babylon/sky.js';

test('daylight limits accumulated sky chroma without changing either luminance',()=>{
 const Y=c=>.2126*c.r+.7152*c.g+.0722*c.b;
 for(const [up,direct] of [[.8,1],[.18,.6],[.9,0],[0,1]]){
  const key=new Color3(.97,.92,.84),sky=new Color3(.628,1.014,1.9);
  const sun={diffuse:key.clone(),specular:key.clone()},fill={diffuse:sky.clone()};
  cloudLightColour(sun,fill,up,direct);
  assert.ok(Math.abs(Y(key)-Y(sun.diffuse))<1e-9);
  assert.ok(Math.abs(Y(sky)-Y(fill.diffuse))<1e-9);
  assert.deepEqual(sun.specular,sun.diffuse);
  if(up*direct>0)assert.ok(sun.diffuse.r/sun.diffuse.b>key.r/key.b);
  else assert.deepEqual(sun.diffuse,key);
  if(up===0)assert.deepEqual(fill.diffuse,sky);
  const span=fill.diffuse.b-fill.diffuse.r;
  assert.ok(span>0&&span<=sky.b-sky.r);
  if(up>.3)assert.ok(span/Y(sky)<=.06+.30*direct+1e-9);
  assert.ok(fill.diffuse.b>fill.diffuse.g&&fill.diffuse.g>fill.diffuse.r);
 }
});

test('the sky meter leaves broken cloud and twilight alone and bounds deck adaptation',()=>{
 assert.equal(deckExposure(.78,1),1);
 assert.equal(deckExposure(.78,.9),1);
 assert.equal(deckExposure(.03,0),1);
 let last=1;
 for(let i=100;i>=0;i--){
  const gain=deckExposure(.78,i/100);
  assert.ok(gain>=last&&gain-last<.004);
  last=gain;
 }
 assert.ok(Math.abs(Math.log2(last)-.18)<1e-9);
});

test('both Bjorli cameras opt into the same daylight profile',()=>{
 for(const view of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+view;
  assert.ok(dynamicSunFor(url));
  for(const key of ['scenery44','mountainStructure','scenery43','scenery42','scenery19','scenery13']){
   assert.ok(!dynamicSunFor(url+'&'+key+'=0'));
  }
 }
 assert.ok(dynamicSunFor('?location=molde'));
});

test('direct and diffuse light conserve horizontal irradiance across the daylight range',()=>{
 const light=(r,g,b,intensity)=>({diffuse:{r,g,b},intensity});
 const energy=({diffuse:{r,g,b},intensity})=>intensity*(.2126*r+.7152*g+.0722*b);
 for(const up of [-.1,0,.08,.27,.75,1])for(const direct of [0,.2,.6,1])
 for(const km of [10,45,110])for(const cinematic of [true,false]){
  const sun=light(1,.93,.81,2*direct),sky=light(.8,.96,1.1,1.4),forest={};
  const total=()=>energy(sun)*Math.max(up,0)+energy(sky);
  const before=total();
  mountainSunlight(sun,sky,up,direct,1.1,km,cinematic,forest);
  assert.ok(Math.abs(total()-before)<1e-10);
  assert.ok(Math.abs(forest.direct*2-sun.intensity)<1e-10);
  assert.ok(Math.abs(forest.diffuse/1.1-sky.intensity/1.4)<1e-10);
  assert.ok(sky.intensity>0);
  if(up<=0||km<18||direct<=.25)assert.equal(sky.intensity,1.4);
  else assert.ok(sky.intensity<1.4);
 }
});

test('low sun fades continuously into the shadow atlas without extra samples',()=>{
 assert.equal(smoothSunWeight(.02),0);
 assert.equal(smoothSunWeight(.22),1);
 let last=0;
 for(let i=0;i<250;i++){
  const w=smoothSunWeight(i/1000);
  assert.ok(w>=last&&w-last<.01);
  last=w;
 }
 const sources=flag=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&scenery44=${flag}'};
  const {groundTransmissionWGSL}=await import('./cloud-shadow.js');
  const {dynamicSun}=await import('./atmosphere-profile.js');
  const {ridgeFunctions}=await import('./ridge-light.js');
  console.log(JSON.stringify([groundTransmissionWGSL,ridgeFunctions(dynamicSun)]));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url)}));
 const a=sources(0),b=sources(1);
 for(let i=0;i<2;i++){
  assert.notEqual(a[i],b[i]);
  assert.deepEqual(a[i].match(/textureSampleLevel\([^;]+;/g),b[i].match(/textureSampleLevel\([^;]+;/g));
 }
 assert.match(b[0],/if\(ridge<=0\.\)\{return 0\.;\}\s*return ridge\*groundCloudTransmission/);
 assert.doesNotMatch(a[0],/mountainBeam/);
 const [,base,gain]=b[0].match(/transmission\*=([.\d]+)\+([.\d]+)\*transmission/).map(Number);
 assert.equal(base+gain,1);
 assert.ok(base>0&&gain>0);
});
