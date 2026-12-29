import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';

function render(search){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:${JSON.stringify(search)}};
  const {cloudMarchSources,cloudFieldWGSL,mediaWGSL}=await import('./src/rendering/babylon/clouds-wgsl.js');
  const {shadowMarchWGSL}=await import('./src/rendering/babylon/cloud-shadow.js');
  const tiers=[0,1,2,3].map(t=>cloudMarchSources(t));
  console.log(JSON.stringify({tiers,cloudFieldWGSL,shadow:mediaWGSL+shadowMarchWGSL,
   vanilla:cloudMarchSources(3,{vanilla:true})}));
 `],{maxBuffer:2000000}));
}

test('M51 replaces the opaque parcel floor for all ray types and preserves the M50 sampling budget',()=>{
 const before=render('?location=bjorli&scenery51=0');
 const after=render('?location=bjorli&scenery51=1');
 assert.deepEqual(after,render('?location=bjorli'));
 assert.deepEqual(after,render('?location=bjorli&sceneryreview=explorer'));
 assert.equal(before.cloudFieldWGSL,after.cloudFieldWGSL);
 assert.deepEqual(before.vanilla,after.vanilla);
 assert.match(after.shadow,/let condensed=/);
 const calls=s=>s.match(/texture\w+\(\w+|\bfor\s*\(|\b(?:exp|pow|shapeAt|media|sunlight|stbn)\(/g);
 for(const [i,t] of after.tiers.entries()){
  assert.match(before.tiers[i].mediaWGSL,/body.y=max\(body.y,.76\*water\)/);
  assert.doesNotMatch(t.mediaWGSL,/\.76\*water|water-fray/);
  assert.match(t.mediaWGSL,/let plume=condensed\*water/);
  assert.match(t.cloudMarchWGSL,/let phaseOffset=fract/);
  assert.ok(t.cloudMarchWGSL.includes('let skip=select(stepSize,max(emptyStride,min(90.,2.5*stepSize)),volume.y<0.);'));
  assert.ok(t.cloudMarchWGSL.includes('dist=min(end,dist+skip);'));
  assert.match(t.mediaWGSL,/let owned=\(cap>=.22 \|\| localAir>=1.\) && !any\(inside.zw\)/);
  assert.match(t.mediaWGSL,/localAir>=1. && !any\(inside.zw\) && \(cap<=0. \|\| altitude-base.y>=guide.z\)/);
  assert.ok(t.mediaWGSL.indexOf('let localAir=')<t.mediaWGSL.indexOf('field=weatherAt'));
  assert.doesNotMatch(before.tiers[i].mediaWGSL,/let localAir=/);
  assert.match(t.mediaWGSL,/if\(!owned\)\{field=weatherAt/);
  assert.match(t.mediaWGSL,/let margin=1.-water\*feed/);
  assert.doesNotMatch(t.mediaWGSL,/smoothstep\(.12,.99,saturation/);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(t[pass].includes(t.mediaWGSL));
   assert.deepEqual(calls(t[pass]),calls(before.tiers[i][pass]));
  }
 }
 // Unified rendering applies the same comparison switch at Molde.
 assert.match(render('?location=molde&scenery51=1').shadow,/let condensed=/);
 assert.doesNotMatch(render('?location=molde&scenery51=0').shadow,/let condensed=/);
});

test('M51 solar interval reuse keeps path length and integrates the first linear gradient',()=>{
 const {tiers}=render('?location=bjorli&scenery51=1');
 for(const {cloudMarchWGSL,reflectedMarchWGSL} of tiers){
  assert.match(cloudMarchWGSL,/let reuseFirst=count>=2. && first<=25./);
  assert.match(cloudMarchWGSL,/var carry=dist\*\.5\/\(1\.\+3\.\*j\)/);
  assert.doesNotMatch(reflectedMarchWGSL,/originSigma/);
 }
 for(const n of [2,3,4,5])for(const j of [.435,.5,.565]){
  const first=100/(n*n),second=first*(1+3*j);
  const carry=first*.5/(1+3*j);
  const sigma=x=>.012+.0001*x;
  const estimated=(first-carry)*sigma(0)+carry*sigma(second);
  assert.ok(Math.abs(estimated-first*sigma(first/2))<1e-10);
  assert.ok(Math.abs((first-carry)+(3*first+carry)-4*first)<1e-10);
 }
});

test('local weather chart expansion stays within a metre through the region and 45 km sightline',()=>{
 const {tiers}=render('?location=bjorli&scenery51=1');
 assert.match(tiers[0].mediaWGSL,/70\.710678\*chartN/);
 for(const radius of [6359000,6360000,6370000])for(let r=0;r<=150000;r+=5000){
  for(let i=0;i<180;i++){
   const t=i*Math.PI/90,n=r/Math.hypot(radius,r);
   const a=n*Math.cos(t),b=n*Math.sin(t),k=1.5+a*a-b*b;
   const x=a*Math.sqrt(6/(k+Math.sqrt(k*k-6*a*a))),y=b*Math.sqrt(6/(3-x*x));
   const u=Math.SQRT2*a*(1+b*b/3),v=Math.SQRT2*b*(1+a*a/3);
   assert.ok(radius*Math.hypot(u-x,v-y)/Math.SQRT2<1);
  }
 }
});
