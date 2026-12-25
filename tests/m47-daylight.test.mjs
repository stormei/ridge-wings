import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {soaringDaylightFor} from '../src/rendering/babylon/soaring-daylight.js';

test('both Bjorli views inherit the existing comparison switches',()=>{
 for(const view of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+view;
  assert.ok(soaringDaylightFor(url));
  for(const key of ['scenery47','alpineDrifts','scenery45','valleyAir','scenery44','cloudCrowns']){
   assert.ok(!soaringDaylightFor(url+'&'+key+'=0'));
  }
 }
 assert.ok(!soaringDaylightFor('?location=molde'));
});

function capture(flag){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&cloudSilhouette=0&scenery47=${flag}'};
  const {cloudMarchSources}=await import('./clouds-wgsl.js');
  const {aerialShader}=await import('./aerial-perspective.js');
  const {mountainSunlight}=await import('./daylight-balance.js');
  const light=[];
  for(const cinematic of [true,false])for(const km of [10,95])for(const direct of [0,1]){
   const sun={diffuse:{r:1,g:1,b:1},intensity:direct};
   const fill={diffuse:{r:1,g:1,b:1},intensity:1};
   mountainSunlight(sun,fill,.7,direct,1,km,cinematic,{});
   light.push([sun.intensity,fill.intensity]);
  }
  console.log(JSON.stringify({light,air:aerialShader(false,true),tiers:[0,1,2,3].map(i=>cloudMarchSources(i))}));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:2000000}));
}

test('directional contrast conserves power and cloud lighting keeps the M46 sampling budget',()=>{
 const a=capture(0),b=capture(1);
 b.light.forEach(([sun,sky],i)=>{
  const [key,fill]=a.light[i];
  assert.ok(Math.abs(.7*(sun-key)+sky-fill)<1e-10);
  if(i%4===3)assert.ok(sun>key&&sky<fill&&sky>0);
  else assert.deepEqual(b.light[i],a.light[i]);
 });
 const budget=s=>s.match(/texture\w+\(|\bfor\s*\(|\bloop\s*\{|uniform \w+/g);
 assert.notEqual(a.air,b.air);
 assert.deepEqual(budget(a.air),budget(b.air));
 for(const [i,t] of b.tiers.entries()){
  assert.equal(t.mediaWGSL,a.tiers[i].mediaWGSL);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.match(t[pass],/shoulder=exposed\*exposed\*exposed;/);
   assert.doesNotMatch(a.tiers[i][pass],/shoulder=exposed\*exposed\*exposed;/);
   assert.deepEqual(budget(t[pass]),budget(a.tiers[i][pass]));
  }
 }
});

test('cloud relief broadens coherent groups without overwriting forecast channels',async()=>{
 const {readFileSync}=await import('node:fs');
 const {withCloudGroups}=await import('../src/rendering/babylon/cloud-groups.js');
 const {cloudReliefFor}=await import('../src/rendering/babylon/soaring-daylight.js');
 for(const camera of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+camera;
  assert.ok(cloudReliefFor(url));
  assert.ok(!cloudReliefFor(url+'&cloudRelief=0'));
  assert.ok(!cloudReliefFor(url+'&scenery47=0'));
 }
 const data=readFileSync(new URL('../src/rendering/babylon/fields/weather.bin',import.meta.url));
 const weather={width:512,height:512,data};
 const summarize=enabled=>{
  const packed=withCloudGroups(weather,enabled).data;
  // Compare mean growth over 32 × 32 texel neighbourhoods, so extra
  // pixel noise alone cannot satisfy the variation check.
  const regions=new Float64Array(256);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const i=4*(512*y+x);
   for(let j=i;j<i+3;j++)assert.equal(packed[j],data[j]);
   regions[(y>>5)*16+(x>>5)]+=packed[i+3]/1024;
  }
  const mean=regions.reduce((s,v)=>s+v,0)/regions.length;
  return {mean,sd:Math.sqrt(regions.reduce((s,v)=>s+(v-mean)**2,0)/regions.length)};
 };
 const a=summarize(false),b=summarize(true);
 assert.ok(b.sd>1.2*a.sd&&Math.abs(b.mean-a.mean)<8);
});

test('near reconstruction changes only bounded gains and keeps distant weights and shadow history',()=>{
 const shaders=flag=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&cloudFine=0&cloudRelief=${flag}'};
  const {temporalShader}=await import('./cloud-temporal.js');
  console.log(JSON.stringify([0,1,2,3].map(i=>[temporalShader(false,i),temporalShader(true,i)])));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url)}));
 const a=shaders(0),b=shaders(1);
 for(const [i,[eye,shadow]] of b.entries()){
  assert.equal(shadow,a[i][1]);
  assert.match(eye,/contrast=mix\(2.65,.55,distant\)/);
  assert.match(eye,/coverage=clamp\(.*low.a,high.a\)/);
  assert.match(eye,/relief=clamp\(.*low.rgb,high.rgb\)/);
  assert.equal(eye.replace('.42*sampleSum.a+.55','.32*sampleSum.a+.32').replace('2.65,.55,distant','1.85,.55,distant'),a[i][0]);
 }
});

test('valley silhouettes share a bounded weather envelope across eye, mirror and shadow sources',async()=>{
 const {cloudSilhouetteFor}=await import('../src/rendering/babylon/soaring-daylight.js');
 for(const mode of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+mode;
  assert.ok(cloudSilhouetteFor(url));
  for(const key of ['cloudSilhouette','cloudRelief','scenery47'])assert.ok(!cloudSilhouetteFor(url+'&'+key+'=0'));
 }
 const sources=flag=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&cloudSilhouette=${flag}'};
  const {cloudMarchSources}=await import('./clouds-wgsl.js');
  console.log(JSON.stringify([0,1,2,3].map(t=>cloudMarchSources(t))));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:2000000}));
 const old=sources(0),current=sources(1);
 for(const [i,t] of current.entries()){
  assert.doesNotMatch(old[i].mediaWGSL,/let column=h.xy/);
  for(const pass of Object.keys(t)){
   assert.ok(t[pass].includes(t.mediaWGSL));
   const reads=s=>s.match(/texture\w+\(|\bfor\s*\(|uniform \w+/g);
   assert.deepEqual(reads(t[pass]),reads(old[i][pass]));
  }
  const seed=t.mediaWGSL.indexOf('let tower=');
  assert.ok(seed>=0&&seed<t.mediaWGSL.indexOf('let maxWeather='));
  assert.match(t.mediaWGSL,/let local=vec3f\(banks.x,max\(banks.y,tower\),field.b\)/);
  assert.match(t.mediaWGSL,/let tower=saturate\(.*\)\*vigour\*cellGrowth;/);
  const [,shallow,deep]=t.mediaWGSL.match(/column-vec2f\(([.\d]+),([.\d]+)\)\*plumeStrength/).map(Number);
  assert.ok(shallow>0&&shallow<deep&&deep<1);
  // Positive derivative even at full strength. No movement at the
  // cloud base, inversion or when a closed deck turns growth off.
  for(const rate of [shallow,deep])for(const strength of [0,.5,1]){
   let previous=-1;
   for(let n=0;n<=100;n++){
    const h=n/100,mapped=h-rate*strength*h*(1-h);
    assert.ok(mapped>previous&&mapped<=h);
    if(n===0||n===100||strength===0)assert.equal(mapped,h);
    previous=mapped;
   }
  }
 }
});

test('fine clouds preserve the native field, reduce plateaus and keep the map seam continuous',async()=>{
 const {cloudFineFor}=await import('../src/rendering/babylon/soaring-daylight.js');
 const {withCloudGroups}=await import('../src/rendering/babylon/cloud-groups.js');
 const {readFileSync}=await import('node:fs');
 for(const mode of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+mode;
  assert.ok(cloudFineFor(url));
  for(const opt of ['cloudFine','cloudSilhouette','cloudRelief','scenery47'])assert.ok(!cloudFineFor(url+'&'+opt+'=0'));
 }
 const data=readFileSync(new URL('../src/rendering/babylon/fields/weather.bin',import.meta.url));
 const weather={width:512,height:512,data};
 const old=withCloudGroups(weather,true).data;
 const map=withCloudGroups(weather,true,true).data;
 assert.deepEqual(map,withCloudGroups(weather,true,true).data);
 let saturated=0,shift=0,seam=0,variation=0;
 const alpha=(x,y)=>map[4*((x&511)+512*(y&511))+3];
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const i=4*(x+512*y);
  for(let j=i;j<i+3;j++)assert.equal(map[j],data[j]);
  const a=alpha(x,y);
  saturated+=a===255;
  shift+=a-old[i+3];
  const dx=Math.abs(a-alpha(x+1,y)),dy=Math.abs(a-alpha(x,y+1));
  variation+=dx+dy;
  if(x===511)seam+=dx;
  if(y===511)seam+=dy;
 }
 assert.equal(saturated,0);
 assert.ok(Math.abs(shift)/512**2<12);
 assert.ok(variation>0&&seam*512<variation*1.6);
});

test('fine resolve sharpens the same four rays without changing history or march budgets',()=>{
 const capture=flag=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&cloudDepthLight=0&cloudFine=${flag}'};
  const {temporalShader}=await import('./cloud-temporal.js');
  const {cloudMarchSources}=await import('./clouds-wgsl.js');
  console.log(JSON.stringify([0,1,2,3].map(i=>[temporalShader(false,i),temporalShader(true,i),cloudMarchSources(i)])));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:2000000}));
 const a=capture(0),b=capture(1);
 for(const [i,[eye,shadow,march]] of b.entries()){
  assert.equal(shadow,a[i][1]);
  assert.deepEqual(march,a[i][2]);
  const calls=s=>s.match(/texture\w+\([^;]+;|\bfor\s*\(|uniform \w+/g);
  assert.deepEqual(calls(eye),calls(a[i][0]));
  assert.match(eye,/let kernel=f\*f\*\(3.-2.\*f\)/);
  assert.match(eye,/edge\*\(\.58\+\.42\*distant\)/);
  assert.match(eye,/coverage=clamp\(.*low.a,high.a\)/);
  assert.equal(eye.slice(eye.indexOf('let interior=')),a[i][0].slice(a[i][0].indexOf('let interior=')));
 }
});
