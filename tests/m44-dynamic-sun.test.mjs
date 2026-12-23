import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {dynamicSunFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {mountainSunlight} from '../src/rendering/babylon/daylight-balance.js';
import {smoothSunWeight} from '../src/rendering/babylon/sky.js';

test('both Bjorli cameras opt into the same daylight profile',()=>{
 for(const view of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+view;
  assert.ok(dynamicSunFor(url));
  for(const key of ['scenery44','mountainStructure','scenery43','scenery42','scenery19','scenery13']){
   assert.ok(!dynamicSunFor(url+'&'+key+'=0'));
  }
 }
 assert.ok(!dynamicSunFor('?location=molde'));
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
