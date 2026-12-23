import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudEdgesFor,regionalCloudShapeFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {frameOffset,temporalShader} from '../src/rendering/babylon/cloud-temporal.js';

test('M39 edge control retains the opening cloud shapes for a matched comparison',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const site='?location=bjorli'+mode;
  assert.ok(cloudEdgesFor(site));
  assert.ok(regionalCloudShapeFor(site+'&cloudEdges=0'));
  for(const flag of ['cloudEdges=0','scenery39=0','scenery38=0','vegetationeditor=1','watereditor=1']){
   assert.ok(!cloudEdgesFor(site+'&'+flag));
  }
 }
 assert.ok(!cloudEdgesFor('?location=molde&cloudEdges=1'));
});

test('only regional interleaved colour uses the four-pair filter',()=>{
 for(let tier=0;tier<4;tier++){
  for(const [shadow,regional] of [[true,true],[true,false],[false,false]]){
   assert.equal(temporalShader(shadow,tier,regional,true),temporalShader(shadow,tier,regional,false));
  }
  const source=temporalShader(false,tier,true,true);
  const kernel=source.slice(source.indexOf('if(scale==4){'),source.indexOf('let current='));
  assert.match(kernel,/for\(var k=0;k<4;k\+\+\)/);
  assert.equal(kernel.match(/textureLoad\(/g).length,2);
  // A cross check outside each corner plus two history samples.
  assert.equal(kernel.match(/textureSampleLevel\(/g).length,3);
  assert.match(kernel,/weightedM\+=weight\*rgba.a\*metrics.x/);
  assert.match(kernel,/uniforms.temporal.x>.5/);
  assert.match(kernel,/clamp\(depth,0.,64000.\)\*resolved.a/);
  assert.doesNotMatch(kernel,/!fresh/);
 }
});

test('shifted samples cover odd output sizes and preserve distance through a partial edge',()=>{
 for(let phase=0;phase<16;phase++){
  const offset=frameOffset(phase);
  for(const x of [0,1,2,3,718,719])for(const y of [0,1,2,3,448,449]){
   const grid=[x,y].map((p,i)=>(p-offset[i])/4);
   const f=grid.map(v=>v-Math.floor(v));
   let total=0,alpha=0,weighted=0;
   for(let k=0;k<4;k++){
    const dx=k%2,dy=k>>1;
    const w=(dx?f[0]:1-f[0])*(dy?f[1]:1-f[1]);
    const a=k===0?0:.6;
    total+=w;alpha+=a*w;
    weighted+=a*w*(a===0?45000:3200);
   }
   assert.equal(total,1);
   if(alpha>0)assert.ok(Math.abs(weighted/alpha-3200)<1e-9);
   else assert.equal(weighted,0);
  }
 }
});

test('edge jitter stays centred without new samples or changes to the reflected view',()=>{
 for(let tier=0;tier<4;tier++){
  const variant=edges=>cloudMarchSources(tier,{regional:true,scatter:true,sculpt:true,edges});
  const before=variant(false),after=variant(true);
  assert.equal(before.mediaWGSL,after.mediaWGSL);
  assert.equal(before.reflectedMarchWGSL,after.reflectedMarchWGSL);
  const jitter=/let jitter=([.\d]+)\+([.\d]+)\*stbn/;
  const [,start,span]=after.cloudMarchWGSL.match(jitter).map(Number);
  assert.equal(start+span/2,.5);
  assert.ok(span>0&&span<.5);
  const normalized=s=>s.replace(/\/\/.*$/gm,"").replace(jitter,"let jitter=stbn");
  assert.equal(normalized(before.cloudMarchWGSL),normalized(after.cloudMarchWGSL));
 }
});
