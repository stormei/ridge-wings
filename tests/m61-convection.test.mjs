import test from 'node:test';
import assert from 'node:assert/strict';
import {createConvectiveVolume,convectionSlices} from '../src/rendering/clouds/convective-volume.js';

const source=Object.freeze({x:0,z:0,base:1300,cloudTop:2010,cloud:.76,cloudSupply:.65,cloudRadius:740,
 cloudAspect:1.3,cloudAngle:.46,cloudLobe:.32,cloudShear:Object.freeze({x:270,z:-80})});
const n=80,plane=n*n;
function render(sources,x=0){
 const v=createConvectiveVolume(n,8000);
 const bounds={set(...values){this.values=values;}};
 const count=v.update(sources,{x,z:0},1000,bounds);
 return {count,data:v.bytes,bounds:bounds.values};
}
test('M61 follows the source ceiling and leaves clear air empty',()=>{
 for(const s of [[],[{...source,cloud:0}],[{...source,cloudTop:1200}],[{...source,x:50000}]]){
  const r=render(s);
  assert.equal(r.count,0);
  assert.ok(!r.data.some(Boolean));
 }
 const {data}=render([source]);
 assert.equal(data.length,plane*convectionSlices);
 assert.ok(data.subarray(0,plane).some(Boolean));
 for(let k=0;k<convectionSlices;k++){
  const height=1-Math.sqrt(1-(k+.5)/convectionSlices);
  if(height>.71)assert.ok(!data.subarray(k*plane,(k+1)*plane).some(Boolean));
 }
});
test('M61 moving the camera across a texel preserves every common voxel',()=>{
 const a=render([source]),b=render([source],100);
 assert.equal(a.bounds[0]+100,b.bounds[0]);
 for(let j=0;j<n*convectionSlices;j++){
  assert.deepEqual(a.data.subarray(j*n+1,(j+1)*n),b.data.subarray(j*n,(j+1)*n-1));
 }
});
test('a single unsheared M61 source cannot form detached condensate above a gap',()=>{
 for(const cloudLobe of [.01,.17,.32,.61,.87]){
  const {data}=render([{...source,cloudLobe,cloudShear:{x:0,z:0}}]);
  // Shear translates the column between slices. With no translation,
  // every density threshold must have support from the layer below.
  let crown=false;
  for(let i=plane;i<data.length;i++){
   if(data[i]>data[i-plane])assert.fail(`unsupported water at voxel ${i} for seed ${cloudLobe}`);
   if(i>=plane*12&&data[i]>0)crown=true;
  }
  assert.ok(crown,'retain vertical development');
 }
});
test('M61 source identity changes the silhouette and an empty refresh clears old water',()=>{
 const v=createConvectiveVolume(n,8000),focus={x:0,z:0},bounds={set(){}};
 const draw=sources=>v.update(sources,focus,1000,bounds);
 draw([source]);
 const first=v.bytes.slice();
 draw([{...source,cloudLobe:.87}]);
 const upper=plane*13;
 assert.ok(first.subarray(upper).some(Boolean));
 assert.notDeepEqual(v.bytes.subarray(upper),first.subarray(upper));
 assert.equal(draw([]),0);
 assert.ok(!v.bytes.some(Boolean));
 draw([source]);
 assert.deepEqual(v.bytes,first);
});
test('M61 permits overlapping towers with independent depth, shear and decay',()=>{
 const second={...source,cloudTop:1650,x:350,cloudLobe:.76,cloudShear:{x:-410,z:270}};
 const a=render([source]).data,merged=render([source,second]).data;
 assert.ok(merged.every((x,i)=>x>=a[i]));
 assert.ok(merged.some((x,i)=>x>a[i]));
 const above=Math.ceil((.35*1.65)*convectionSlices);
 assert.deepEqual(merged.subarray(above*plane),a.subarray(above*plane));
 assert.notDeepEqual(render([{...source,cloudShear:second.cloudShear}]).data,a);
 assert.notDeepEqual(render([{...source,cloudSupply:0}]).data,a);
 assert.deepEqual(render([source]).data,a);
});
test('M61 shares density with shadow and reflection and keeps M60 available',async()=>{
 globalThis.location={search:'?location=bjorli'};
 const {cloudMarchSources}=await import('../src/rendering/babylon/clouds-wgsl.js');
 for(let tier=0;tier<=3;tier++){
  const c=cloudMarchSources(tier,{convection:true});
  assert.match(c.mediaWGSL,/textureSampleLevel\(convectiveWater,/);
  assert.doesNotMatch(c.mediaWGSL,/textureSampleLevel\(flightGuide,/);
  for(const shader of [c.cloudMarchWGSL,c.reflectedMarchWGSL]){
   assert.ok(shader.includes(c.mediaWGSL));
   assert.match(shader,/localTransmission/);
   assert.match(shader,/incoming.z/);
  }
  assert.doesNotMatch(cloudMarchSources(tier,{plumes:true}).cloudMarchWGSL,/convectiveWater|localTransmission/);
 }
});

test('M61 shades folds from the existing shape and detail samples in both views',async()=>{
 globalThis.location={search:'?location=bjorli'};
 const {cloudMarchSources}=await import('../src/rendering/babylon/clouds-wgsl.js');
 for(const tier of [0,1,2,3]){
  const m=cloudMarchSources(tier,{convection:true});
  const plume=cloudMarchSources(tier,{plumes:true});
  for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.match(m[key],/fn media\(.*\)->vec3f/);
   assert.match(m[key],/let contour=1\.\+volume\.z/);
   assert.match(m[key],/let baseShade=/);
   assert.equal(m[key].match(/textureSampleLevel\(detailVolume,/g).length,1);
   assert.doesNotMatch(plume[key],/fringeLoss|let baseShade=/);
  }
 }
});

test('M61 rejects incompatible parallax only on the interleaved colour pass',async()=>{
 const {temporalShader}=await import('../src/rendering/babylon/cloud-temporal.js');
 const shader=(flags,volume)=>temporalShader(...flags,volume);
 const profile=[false,1,true,true,true,true,true];
 const previous=shader(profile,false),candidate=shader(profile,true);
 assert.doesNotMatch(previous,/minFlow|parallax/);
 assert.match(candidate,/cloudFlow\+=weight\*rgba\.a\*metrics\.yz/);
 assert.match(candidate,/motionSum=mix\(motionSum,cloudFlow\/max\(\.001,sampleSum\.a\),cloudWeight\)/);
 assert.match(candidate,/maxFlow-minFlow/);
 assert.match(candidate,/resolved=mix\(resolved,sampleSum,parallax\*mix\([^;]+mismatch\)/);
 assert.match(candidate,/mix\(\.25,1\.,parallax\)/);
 const samples=s=>s.match(/texture(?:Load|SampleLevel)\(\w+/g);
 assert.deepEqual(samples(candidate),samples(previous));
 for(const i of [0,2,3,4,5,6]){
  const flags=profile.slice();
  flags[i]=!flags[i];
  assert.equal(shader(flags,true),shader(flags,false));
 }
});

test('M61 only sharpens resolved near coverage, preserving shaft opacity and depth',async()=>{
 const {cloudCompositeShader}=await import('../src/rendering/babylon/cloud-resolve.js');
 const legacy=cloudCompositeShader(true,true,true);
 const current=cloudCompositeShader(true,true,true,true);
 assert.equal(current.split('let distant=')[0],legacy.split('let distant=')[0]);
 assert.equal(current.match(/textureSampleLevel/g).length,2);
 for(const opts of [[false,true,true],[true,false,true],[true,true,false]]){
  assert.equal(cloudCompositeShader(...opts,true),cloudCompositeShader(...opts,false));
 }
 assert.match(current,/let t=saturate\(\(alpha-\.22\)\/\.78\)/);
 const gain=Number(current.match(/let coverage=alpha\+([.\d]+)\*/)[1]);
 assert.ok(gain>0&&gain<.78);
 for(const amount of [0,.5,1]){
  let last=-1;
  for(let i=0;i<=1000;i++){
   const a=i/1000,t=Math.max(0,(a-.22)/.78);
   const coverage=a+gain*amount*t*(1-t)*(2*t-1);
   assert.ok(coverage>last&&coverage<=1);
   if(a<=.22||a===1||!amount)assert.equal(coverage,a);
   last=coverage;
  }
 }
});
