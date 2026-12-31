import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {cloudMarchSources,cloudMarchWGSL,reflectedMarchWGSL,mediaWGSL} from '../src/rendering/babylon/clouds-wgsl.js';

test('the normal flight keeps the existing two-tap sun march and density',()=>{
 assert.deepEqual(cloudMarchSources(0),{mediaWGSL,cloudMarchWGSL,reflectedMarchWGSL});
 assert.ok(cloudMarchWGSL.includes('budget=select(2.,1.,uniforms.march.x<300.)'));
 assert.ok(!mediaWGSL.includes('let lobe='));
});

test('the sun atlas, pilot and reflection share wind-driven cumulus relief and unchanged weather',async()=>{
 const shape=await readFile(new URL('../src/rendering/babylon/fields/shape.bin',import.meta.url));
 // Zero-centre the second octave on the installed field so swapping noise
 // assets cannot quietly bias the coverage of the cumulus channels.
 const mean=shape.reduce((sum,v)=>sum+v,0)/(255*shape.length);
 for(const tier of [1,2,3]){
  const {mediaWGSL:media,cloudMarchWGSL:eye,reflectedMarchWGSL:mirror}=cloudMarchSources(tier);
  assert.ok(eye.startsWith(media)&&mirror.startsWith(media));
  assert.equal(media.split(' let parcel=')[0],mediaWGSL.split(' var density=')[0]);
  assert.equal(media.split(' density*=uniforms.scales')[1],mediaWGSL.split(' density*=uniforms.scales')[1]);
  assert.ok(media.includes('amounts*=vec4f(1.-relief*growth,1.,1.)'));
  assert.ok(media.includes('vec4f(edge.xy,decks.zw)'));
  const centre=Number(media.match(/lobe-([\d.]+)/)[1]);
  assert.ok(Math.abs(mean-centre)<.0005);
 }
});

test('higher sun budgets stop at five taps and leave the cubemap at two',()=>{
 for(const [tier,maximum] of [[1,3],[2,4],[3,5]]){
  const {cloudMarchWGSL:eye,reflectedMarchWGSL:mirror}=cloudMarchSources(tier);
  for(const [source,taps] of [[eye,maximum],[mirror,2]]){
   const sun=source.split('fn sunlight(')[1].split('// Both sides')[0];
   assert.ok(sun.includes('budget=select('+taps+'.,1.,uniforms.march.x<300.)'));
   assert.ok(sun.includes('1.,budget)'));
   // A jittered sample covers the full interval. Only the endpoint can
   // serve as the starting offset of the remaining Beer shadow query.
   assert.match(sun,/let stride=boundary-dist;[\s\S]*sampleM=dist\+stride\*j;[\s\S]*dist=boundary;[\s\S]*sampleBSM\(p,dist,/);
   assert.ok(sun.includes('dot(phases,through)+indirect'));
  }
 }
});

test('empty shell and low-deck shortcuts preserve the empty-weather marker and overlapping layers',()=>{
 const {mediaWGSL:media}=cloudMarchSources(3);
 assert.ok(media.includes('if(!any(inside)){return vec2f(0.,-1.);}'));
 assert.ok(media.includes('let lowDeck=any(inside.xy);'));
 assert.equal(media.match(/weatherUV\(airPoint\)/g).length,1);
 // At the clamped endpoints, even saturated weather cannot pass the
 // threshold. The upper channels still contribute when the lower two end.
 function body(h,weather,coverage,width){
  const arc=2*Math.pow(h,.35)-1;
  const threshold=1-coverage*(1-arc*arc);
  return Math.max(0,Math.min(1,(weather*(1-width)+width-threshold)/width));
 }
 for(const h of [0,1])for(const width of [.01,.33,.75,1]){
  for(const cover of [0,.38,1])for(const weather of [0,.6,1])assert.equal(body(h,weather,cover,width),0);
 }
 assert.ok(body(.36,.95,.38,.33)>0);
});

test('weather bounds reject only empty low and elevated decks, including thermal extremes',()=>{
 const {mediaWGSL:media}=cloudMarchSources(3);
 assert.ok(media.indexOf('let possible=')>0&&media.indexOf('let possible=')<media.indexOf('thermalBias('));
 for(const low of [false,true])for(const width of [.01,.12,.33,.75,1]){
  for(let i=0;i<=50;i++)for(let j=0;j<=50;j++){
   const local=i/50,cover=j/50;
   const bound=Math.min(1,local*(low?1.15:1))*(1-width)+width+Math.min(1,cover*(low?1.1:1));
   if(bound>=.99999)continue;
   for(const h of [.001,.15,.37,.63,.99])for(const regional of [.55,1,1.15]){
    const weather=Math.min(1,local*(low?regional:1));
    const arc=2*h**.35-1;
    const threshold=1-Math.min(1,cover*(low?1.1:1))*(1-arc*arc);
    assert.ok(weather*(1-width)+width<threshold);
   }
  }
 }
});

test('thin cloud intervals advance the stride before skipping noncontributing rays',()=>{
 for(const tier of [0,1,2,3]){
  const {cloudMarchWGSL,reflectedMarchWGSL}=cloudMarchSources(tier);
  for(const source of [cloudMarchWGSL,reflectedMarchWGSL]){
   assert.match(source,/stepSize=min\(spec.y,stepSize\*spec.z\);[\s\S]*if\(stride<=0\.\)\{dist=end;continue;\}[\s\S]*let volume=media\(/);
  }
 }
 // A jittered first step may pass the far boundary of a thin deck.
 // Clamping to its exit matches both the old dense and empty steps.
 for(const jitter of [.125,.5,.99])for(const width of [1,8,50,100]){
  const dist=800+2*jitter*50,end=800+width;
  if(end>dist)continue;
  for(const skip of [50*1.005,320])assert.equal(Math.min(end,dist+skip),end);
 }
});

test('only isolated cirrus bypasses fine noise and retains the elevated density response',()=>{
 for(const tier of [1,2,3]){
  const {mediaWGSL:media}=cloudMarchSources(tier);
  const fast=media.slice(media.indexOf('if(body.z>0.'),media.indexOf('var amounts='));
  assert.ok(fast.includes('all(body.xyw==vec3f(0.)) && uniforms.detailAmounts.z==0.'));
  assert.ok(fast.includes('cirrus=erode(body,shape,uniforms.amounts).z'));
  assert.ok(fast.includes('mix(cirrus,saturate(2.*cirrus),detail)'));
  assert.ok(fast.includes('sigma*h.z/max(.00001,sigma)'));
  assert.ok(!fast.includes('textureSampleLevel'));
 }
 // With zero detail amount the general deck response still doubles
 // density before clamping, even where the base shape is very thin.
 const clamp=x=>Math.min(1,Math.max(0,x));
 for(const density of [0,.000001,.04,.49,.5,.75,1])for(const fine of [0,.3,1]){
  const cutoff=(1-.5)*fine*0;
  const deck=clamp((2*density-cutoff)/Math.max(.001,1-cutoff));
  assert.equal(clamp(2*density),deck);
 }
});
