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
 for(const [tier,side] of [256,320,384,512].entries()){
  assert.equal(cloudCascadeSize(tier),side);
  const rig=createCascadeRig(tier);
  assert.deepEqual(rig.mapSize.toArray(),[side,side]);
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
  assert.equal(cascadeTransmissionWGSL.includes('weight.x*weight.y*exp'),tier>0);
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
