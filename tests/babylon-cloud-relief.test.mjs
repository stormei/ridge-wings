import assert from 'node:assert/strict';
import test from 'node:test';
import {Lerp as lerp,Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {nativeCumulusCoverage} from '../src/rendering/clouds/cloud-coverage.js';

const standard=cloudMarchSources(0);
const enhanced=[1,2,3].map(cloudMarchSources);
function smoothstep(x,a,b){const t=Clamp((x-a)/(b-a));return t*t*(3-2*t);}

test('the variable underside erodes only the lower channels inside the cloud shell',()=>{
 assert.doesNotMatch(standard.mediaWGSL,/baseLift/);
 for(const {mediaWGSL:source} of enhanced){
  assert.equal(source.match(/weatherAt\(/g).length,1);
  assert.equal(source.match(/shapeAt\(/g).length,2);
  assert.match(source,/let deckCover=cover\.x;/);
  assert.match(source,/let sheet=smoothstep\(\.42,\.94,deckCover\)/);
  assert.match(source,/mix\(\.052,\.26,sheet\)\*\(\.65\*pockets\+\.35\*folds\)/);
  assert.match(source,/smoothstep\(baseLift,baseLift\+mix\(\.045,\.12,sheet\),h.xy\)/);
  assert.match(source,/erode\(body,shape,amounts\)\*vec4f\(underside,1\.,1\.\)/);
 }
 // A thick layer has an irregular base even if its pre-erosion
 // density is saturated. By 40% of its height all columns recover.
 function underside(cover,h,pocket,fold){
  const sheet=smoothstep(nativeCumulusCoverage(cover),.42,.94);
  const lift=lerp(.052,.26,sheet)*(.65*pocket+.35*fold);
  return smoothstep(h,lift,lift+lerp(.045,.12,sheet));
 }
 assert.equal(underside(.98,.13,0,0),1);
 assert.equal(underside(.98,.13,1,1),0);
 assert.equal(underside(.98,.4,1,1),1);
 assert.equal(underside(.38,.1,1,1),1);
});

test('dense decks fade with distance in the pilot and reflected views without shifting nearby cloud depth',()=>{
 assert.doesNotMatch(standard.cloudMarchWGSL,/fadeOut/);
 for(const {cloudMarchWGSL,reflectedMarchWGSL} of enhanced){
  for(const source of [cloudMarchWGSL,reflectedMarchWGSL]){
   assert.match(source,/let fadeOut=smoothstep\(\.40\*limit,limit,distanceM\)/);
   assert.match(source,/let contribution=transmittance\*\(1\.-through\)\*\(1\.-fadeOut\)/);
   assert.match(source,/total\+=contribution\*radiance;\s+transmittance\*=through;\s+weight\+=contribution;[\s\S]*?let meanStep=segmentStart\+stride\*extinctionCentre\(sigma\*stride,through\);\s+depthM\+=contribution\*meanStep;/);
   assert.match(source,/opacity=min\(1\.,weight\/stop\)/);
  }
 }
 // Put a translucent layer in front of an opaque far step.
 // The far step must disappear at the range bound.
 for(const limit of [13000,20000,25000,45000]){
  const near=.25;
  const far=d=>(1-near)*(1-smoothstep(d,.4*limit,limit));
  assert.equal(near+far(.4*limit),1);
  assert.ok(Math.abs(near+far(.7*limit)-.625)<1e-12);
  assert.equal(near+far(limit),near);
  const d=limit-1;
  assert.ok(Math.abs((near*900+far(d)*d)/(near+far(d))-900)<.01);
 }
});

test('the enhanced sky fill neutralizes more of the blue irradiance below the cloud than above',()=>{
 assert.doesNotMatch(standard.cloudMarchWGSL,/let neutral=/);
 for(const {cloudMarchWGSL:source} of enhanced){
  assert.match(source,/let neutral=vec3f\(dot\(diffuse,vec3f\(\.2126,\.7152,\.0722\)\)\)/);
  assert.match(source,/mix\(diffuse,neutral,\.56-\.27\*height\)\*uniforms.skyScale\*skyAccess/);
 }
});

test('Cinematic breaks up weak columns and raises coherent crowns inside the existing cloud shell',()=>{
 const [high,ultra,{mediaWGSL:media}]=enhanced;
 for(const tier of [standard,high,ultra])assert.doesNotMatch(tier.mediaWGSL,/let breakup=/);
 assert.match(media,/let convection=\(1\.-sheet\)/);
 assert.match(media,/amounts\*=vec4f\(1\.\+convection\*breakup,1\.,1\.\)/);
 // Exercise the shader coefficients at the median secondary octave
 // (zero lobe relief), before the final small-scale erosion.
 const [,weak,offset,taper,strong]=media.match(/let breakup=([.\d]+)\*folds-([.\d]+)\+crown\*\(([.\d]+)-([.\d]+)\*plume\)/).map(Number);
 function column(shape,weather,h,sheet){
  const core=lerp(shape,.796,.28);
  const folds=1-smoothstep(core,.68,.91);
  const plume=smoothstep(weather,.06,.85)*(1-folds);
  const amount=1+(1-sheet)*(weak*folds-offset+smoothstep(h,.1,.56)*(taper-strong*plume));
  const arc=2*h**.35-1;
  const body=(.4*(weather-1)+nativeCumulusCoverage(.38)*(1-arc*arc))/.6;
  assert.ok(amount>0);
  return body>(1-shape)*amount;
 }
 // A sheet factor of one turns the new breakup off.
 assert.equal(column(.70,.90,.30,1),true);
 assert.equal(column(.70,.90,.30,0),false);
 assert.equal(column(.85,.85,.65,1),false);
 assert.equal(column(.85,.85,.65,0),true);
 assert.equal(column(.95,1,1,0),false);
});

test('Cinematic uses existing sunward transmission in the pilot view and reflections',()=>{
 const [high,ultra,film]=enhanced;
 for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
  for(const tier of [standard,high,ultra])assert.doesNotMatch(tier[key],/let flank=/);
  const source=film[key];
  assert.match(source,/return vec2f\(dot\(phases,through\)\+indirect,through.z\)/);
  assert.match(source,/let flank=select\(0\.,cellLight\*\(incoming.y-.37\),aboveBase>=0\. && aboveBase<uniforms.depthM.y\)/);
  assert.match(source,/powder\*\(1\.\+\.66\*flank\)/);
  for(const pattern of [/sunlight\(/g,/media\(/g,/textureSampleLevel\(/g,/sampleBSM\(/g]){
   assert.equal(source.match(pattern).length,ultra[key].match(pattern).length);
  }
 }
});
