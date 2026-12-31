import assert from 'node:assert/strict';
import test from 'node:test';
import {createCascadeRig,temporalSize} from '../src/rendering/babylon/cloud-resolve.js';
import {cloudCascadeSize,cloudShadowSources} from '../src/rendering/babylon/cloud-shadow.js';
import {bayer,frameOffset,temporalShader} from '../src/rendering/babylon/cloud-temporal.js';

test('Bjorli can raise cloud history resolution without overriding the adaptive quality limit',()=>{
 for(const [tier,width,height] of [[0,825,510],[1,990,612],[2,1188,734],[3,1518,938]]){
  const size=temporalSize(1650,1020,'cinematic',true,true,tier);
  assert.deepEqual(size.output,{width,height});
  assert.equal(size.width,Math.ceil(width/4));
  assert.equal(size.height,Math.ceil(height/4));
  assert.equal(temporalSize(1650,1020,'cinematic',false,true,tier).width,width);
  for(const quality of ['low','medium']){
   assert.deepEqual(temporalSize(1650,1020,quality,true,true,tier),temporalSize(1650,1020,quality,true));
  }
 }
});

test('the packed atlas, light snapping, history and all receiver footprints share a cascade width',()=>{
 for(const [tier,side] of [320,384,448,576].entries()){
  assert.equal(cloudCascadeSize(tier),side);
  const rig=createCascadeRig(tier);
  assert.deepEqual(rig.mapSize.asArray(),[side,side]);
  assert.equal(rig.cascadeCount,2);
  const {shadowMarchWGSL,shadowLookupWGSL,cascadeTransmissionWGSL}=cloudShadowSources(tier);
  assert.ok(shadowMarchWGSL.includes('position.xy/'+side+'.0'));
  assert.ok(shadowLookupWGSL.includes('radius/'+side+'.0'));
  for(const src of [shadowLookupWGSL,cascadeTransmissionWGSL]){
   assert.ok(src.includes((side-.5)+'/'+side+'.'));
   assert.ok(src.includes('.5/'+side+'.'));
  }
  const filter=temporalShader(true,tier);
  assert.ok(filter.includes('(coord.x/'+side+')*'+side));
  assert.ok(filter.includes('bounds+vec2i('+side+','+side+')-1'));
  assert.ok(filter.includes('clamp(prev,lo+halfTexel,hi-halfTexel)'));
  assert.ok(cascadeTransmissionWGSL.includes('weight.x*weight.y*exp'));
  assert.match(shadowMarchWGSL,/origin\+front\*d-vec3f\(uniforms.shadowDrift.x,0.,uniforms.shadowDrift.y\)/);
 }
});

test('recovery locates every fresh ray at its pixel centre, including incomplete edge blocks',()=>{
 assert.ok(!temporalShader(false,0).includes('sampleGrid'));
 assert.ok(!temporalShader(true,3).includes('sampleGrid'));
 const shader=temporalShader(false,1);
 assert.ok(shader.includes('!fresh && !reprojected'));
 assert.ok(shader.includes('metrics.x*rgb.a'));
 const offsets=[...shader.match(/const phaseShift=.*;/)[0].matchAll(/vec2f\(([-\d.]+),([-\d.]+)\)/g)];
 assert.equal(offsets.length,16);
 const size=temporalSize(1650,1020,'cinematic',true,true,2);
 for(let phase=0;phase<16;phase++){
  const [x,y]=frameOffset(phase);
  assert.equal(bayer[y*4+x],phase);
  for(const [i,offset] of [x,y].entries()){
   const length=i?size.output.height:size.output.width;
   const last=Math.floor((length-1-offset)/4);
   const pixel=last*4+offset;
   assert.equal((pixel+.5-Number(offsets[phase][i+1]))/4,last+.5);
  }
 }
});

test('Bayer history chooses one colour lookup while preserving diagonal motion selection',()=>{
 for(const tier of [0,1,2,3]){
  const shader=temporalShader(false,tier);
  assert.match(shader,/if\(dv.r<nearest.r\)[\s\S]*if\(x!=0 && y!=0\)\{continue;\}/);
  assert.match(shader,/if\(scale==4\)\{[^}]*sampleColor=textureSampleLevel\(currentColor,[^}]*\}else\{\s*sampleColor=textureLoad\(currentColor,neighbor,0\);/);
  assert.match(temporalShader(true,tier),/let sampleColor=textureLoad\(currentColor,neighbor,0\);/);
 }
});

test('filtered scenery shadows keep all four Beer samples in row order across the packed atlas',()=>{
 for(const tier of [0,1,2,3]){
  const {cascadeTransmissionWGSL:source}=cloudShadowSources(tier);
  const taps=[...source.matchAll(/beerTap\(vec2f\(u\.([xy]),v\.([xy])\),(.+?),span\)/g)];
  assert.deepEqual(taps.map(([,x,y,w])=>[x+y,w]),[
   ['xx','left'],['yx','vec2f(right.x,left.y)'],['xy','vec2f(left.x,right.y)'],['yy','right']
  ]);
  assert.match(source,/bounds=clamp\(vec4f\(lo,hi\)/);
  assert.match(source,/u=\(bounds.xz\+cascade\)\*\.5/);
  assert.match(source,/v=bounds.yw/);
  assert.doesNotMatch(source,/for\(var tap/);
 }
});

test('each shadow history pixel reads only the velocity of the closest front in its cascade',()=>{
 for(const tier of [0,1,2,3]){
  const {shadowMarchWGSL}=cloudShadowSources(tier);
  const shader=temporalShader(true,tier);
  assert.match(shadowMarchWGSL,/fragData0=vec4f\(front,/);
  assert.match(shadowMarchWGSL,/fragData1=vec4f\(velocity,0\.,0\.\)/);
  assert.match(shader,/var front=current\.r;\s*var closest=coord;/);
  assert.match(shader,/if\(sampleColor.r<front\)\{front=sampleColor.r;closest=neighbor;\}/);
  assert.equal(shader.match(/textureLoad\(currentMotion,/g).length,1);
  assert.match(shader,/let prev=uv-textureLoad\(currentMotion,closest,0\).xy;/);
  assert.doesNotMatch(shader,/\bmotion\.|\bnearest\./);
 }
});
