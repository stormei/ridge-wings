import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalCloudShapeFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';

test('M39 applies to the Bjorli cockpit and Explorer with independent M38 rollback',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const site='?location=bjorli'+mode;
  assert.ok(regionalCloudShapeFor(site));
  for(const opt of ['scenery39=0','scenery38=0','scenery37=0','scenery36=0','vegetationeditor=1','watereditor=1']){
   assert.ok(!regionalCloudShapeFor(site+'&'+opt));
  }
 }
 assert.ok(!regionalCloudShapeFor('?location=molde&scenery39=1'));
});

test('M39 changes the shared media field without increasing sampling sites or march limits',()=>{
 for(let tier=0;tier<=3;tier++){
  const variant=(sculpt,regional=true)=>cloudMarchSources(tier,{regional,scatter:true,sculpt});
  const a=variant(false),b=variant(true);
  assert.deepEqual(variant(true,false),variant(false,false));
  assert.doesNotMatch(a.mediaWGSL,/plumeStrength/);
  assert.match(b.mediaWGSL,/cloudBody\(weather,vec4f\(cumulusH,h.zw\)/);
  assert.match(b.mediaWGSL,/puffUV=parcel.zxy/);
  assert.match(b.mediaWGSL,/select\(nativeUV,puffUV,all\(density.zw<=vec2f\(0.\)\)\)/);
  const reads=s=>s.match(/\b(textureSampleLevel|textureLoad|shapeAt)\(/g);
  assert.deepEqual(reads(b.mediaWGSL),reads(a.mediaWGSL));
  for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(b[key].startsWith(b.mediaWGSL));
   assert.equal(b[key].slice(b.mediaWGSL.length),a[key].slice(a.mediaWGSL.length));
  }
 }
});

test('maximum plume growth preserves the cloud base and ceiling without inverting a layer',()=>{
 const {mediaWGSL}=cloudMarchSources(0,{regional:true,scatter:true,sculpt:true});
 const [,lo,hi]=mediaWGSL.match(/let rise=smoothstep\(vec2f\(([.\d]+)\),vec2f\(([.\d]+)\),h.xy\)/);
 const [,strength]=mediaWGSL.match(/cumulusH=h.xy-([.\d]+)\*plumeStrength\*rise\*h.xy\*\(1.-h.xy\)/);
 let previous=-1;
 for(let i=0;i<=1000;i++){
  const h=i/1000,t=Math.max(0,Math.min(1,(h-lo)/(hi-lo)));
  const mapped=h-strength*t*t*(3-2*t)*h*(1-h);
  assert.ok(mapped>previous&&mapped<=h);
  if(h===0||h===1)assert.equal(mapped,h);
  previous=mapped;
 }
});
