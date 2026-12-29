import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalLightFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {atmosphereSource} from '../src/rendering/babylon/atmosphere-wgsl.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {aerialShader} from '../src/rendering/babylon/aerial-perspective.js';
import {temporalShader} from '../src/rendering/babylon/cloud-temporal.js';

test('M36 prepares regional light across departure locations and excludes editors',()=>{
 for(const mode of ['', '&sceneryreview=explorer','&plan=1','&pilot=bjorli-1-wave']){
  for(const site of ['bjorli','molde','vaga','voss','sisteron'])assert.ok(regionalLightFor('?location='+site+mode));
  assert.ok(!regionalLightFor('?location=bjorli'+mode+'&scenery36=0'));
 }
 for(const q of ['','?location=bjorli&vegetationeditor=1','?location=bjorli&watereditor=1'])assert.ok(!regionalLightFor(q));
});

test('M36 shares cloud bodies across view, shadows and reflections within the old sample budgets',()=>{
 const samples=source=>source.match(/\b(textureSampleLevel|textureLoad|shapeAt|media|sampleBSM)\(/g);
 for(let tier=0;tier<=3;tier++){
  const base=cloudMarchSources(tier,{regional:false}),next=cloudMarchSources(tier,{regional:true});
  for(const key of Object.keys(base))assert.deepEqual(samples(next[key]),samples(base[key]));
  for(const source of [next.cloudMarchWGSL,next.reflectedMarchWGSL]){
   assert.ok(source.startsWith(next.mediaWGSL));
   assert.ok(source.includes('depthM+=contribution*meanStep'));
   assert.ok(source.includes('segmentStart+stride*extinctionCentre(sigma*stride,through)'));
   assert.ok(source.includes('weight+=contribution'));
   assert.ok(source.includes('let opacity=min(1.,weight/stop)'));
  }
  assert.equal(temporalShader(true,tier,false),temporalShader(true,tier,true));
  assert.deepEqual(samples(temporalShader(false,tier,false)),samples(temporalShader(false,tier,true)));
 }
});

test('M36 keeps the visibility law, horizon and close landscape independent of ridge tint',()=>{
 const before=aerialShader(false,true,false),after=aerialShader(false,true,true);
 assert.equal(before.split('let nearWeight')[0].trim(),after.split('// Longer sightlines')[0].trim());
 assert.match(after,/smoothstep\(1800\.,14500\.,d\)/);
 assert.equal(aerialShader(false,false,true),aerialShader(false,false,false));
 assert.equal(atmosphereSource(false,false),atmosphereSource(false,true));
 assert.match(atmosphereSource(true,true),/let clearSky=/);
});

test('M36 retains front interpolation, street positions, ray limits and deck endpoints',()=>{
 for(let tier=0;tier<=3;tier++){
  const a=cloudMarchSources(tier,{regional:false}),b=cloudMarchSources(tier,{regional:true});
  assert.equal(a.mediaWGSL.split('let evolution=')[0],b.mediaWGSL.split('let evolution=')[0]);
  assert.equal(a.mediaWGSL.split('density*=uniforms.scales')[1],b.mediaWGSL.split('density*=uniforms.scales')[1]);
  for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
   const budgets=s=>s.split('\n').filter(line=>/let (budget|count|limit|threshold|stop|skip)=/.test(line));
   assert.deepEqual(budgets(a[key]),budgets(b[key]));
   assert.match(b[key],/let jitter=.25\+.5\*stbn/);
   assert.match(b[key],/dist=entry\+jitter\*stepSize/);
  }
 }
});

test('M36 reprojects cloud edges in the active subpixel grid and bounds opacity history',()=>{
 const source=temporalShader(false,0,true);
 assert.match(source,/sampleGrid=\(fragmentInputs.position.xy-phaseShift/);
 assert.match(source,/\(sampleGrid\+vec2f\(delta\)\)\/vec2f\(dims\)/);
 assert.match(source,/max\(units.z,units.w\)/);
 const offsets=[...source.split('const phaseShift=')[1].split(';')[0].matchAll(/vec2f\(([-.\d]+),([-.\d]+)\)/g)];
 assert.equal(offsets.length,16);
 const pattern=JSON.parse('['+source.split('const pattern=array<i32,16>(')[1].split(')')[0]+']');
 for(let i=0;i<16;i++){
  const [,dx,dy]=offsets[pattern[i]];
  // The fresh history texel must land at the centre of its source ray.
  assert.equal((i%4+.5-Number(dx))/4,.5);
  assert.equal((Math.floor(i/4)+.5-Number(dy))/4,.5);
 }
});

test('M36 erosion leaves elevated layers alone and increases low-cloud interior contrast',()=>{
 for(let tier=0;tier<=3;tier++){
  const {mediaWGSL}=cloudMarchSources(tier,{regional:true});
  assert.match(mediaWGSL,/edgeWeight=smoothstep\(vec2f\(0\.\),vec2f\(\.11\),density.xy\)/);
  const [rim,span]=mediaWGSL.match(/density\*=vec4f\(([.\d]+)\+([.\d]+)\*edgeWeight,1\.,1\.\)/).slice(1).map(Number);
  assert.ok(rim>0&&rim<1&&rim+span>1&&rim+span<1.2);
 }
});
