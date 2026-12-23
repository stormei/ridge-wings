import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cloudCrownsFor,cloudGroupsFor,cloudBandsFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {withCloudGroups} from '../src/rendering/babylon/cloud-groups.js';
import {temporalShader} from '../src/rendering/babylon/cloud-temporal.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';

test('M40 selects the same weather map across Bjorli cameras and preserves M39 comparisons',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+mode;
  assert.ok(cloudGroupsFor(url));
  assert.ok(cloudCrownsFor(url));
  assert.ok(cloudGroupsFor(url+'&cloudCrowns=0'));
  assert.ok(!cloudCrownsFor(url+'&cloudCrowns=0'));
  assert.ok(!cloudCrownsFor(url+'&scenery40=0'));
  assert.ok(cloudBandsFor(url+'&scenery40=0'));
  for(const opt of ['scenery40=0','cloudBands=0','cloudEdges=0','scenery39=0','scenery38=0','scenery37=0',
    'scenery36=0','vegetationeditor=1','watereditor=1'])assert.ok(!cloudGroupsFor(url+'&'+opt));
 }
 assert.ok(!cloudGroupsFor('?location=molde&scenery40=1'));
});

test('the spare channel has coherent groups, wraps like the weather and preserves all native RGB bytes',()=>{
 const source=readFileSync(new URL('../src/rendering/babylon/fields/weather.bin',import.meta.url));
 const native={data:new Uint8Array(source),width:512,height:512};
 const {data}=withCloudGroups(native);
 assert.deepEqual(data,withCloudGroups(native).data);
 assert.ok(source.equals(native.data));
 const alpha=(x,y)=>data[4*((x&511)+512*(y&511))+3];
 let weak=0,strong=0,near=0,far=0,seam=0;
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const i=4*(y*512+x),a=alpha(x,y);
  for(let j=i;j<i+3;j++)assert.equal(data[j],source[j]);
  weak+=a<64;strong+=a>191;
  near+=Math.abs(a-alpha(x+1,y))+Math.abs(a-alpha(x,y+1));
  far+=Math.abs(a-alpha(x+32,y))+Math.abs(a-alpha(x,y+32));
  if(x===511)seam+=Math.abs(a-alpha(0,y));
  if(y===511)seam+=Math.abs(a-alpha(x,0));
 }
 assert.ok(Math.min(weak,strong)>.1*512**2);
 assert.ok(near<far*.5&&seam*512<near*1.5);
});

test('all M40 tiers share one density function with unchanged sampling and marching budgets',()=>{
 for(let tier=0;tier<4;tier++){
  const variant=(groups,crowns=false)=>cloudMarchSources(tier,{regional:true,sculpt:true,scatter:true,edges:true,groups,crowns});
  const a=variant(false),opening=variant(true),b=variant(true,true);
  assert.deepEqual(variant(false,true),a);
  assert.doesNotMatch(opening.mediaWGSL,/\.855-fine/);
  assert.match(b.mediaWGSL,/\.855-fine/);
  assert.doesNotMatch(a.mediaWGSL,/vigour/);
  assert.match(b.mediaWGSL,/let vigour=field.a/);
  assert.ok(b.mediaWGSL.indexOf('let local=')<b.mediaWGSL.indexOf('let maxWeather='));
  assert.match(b.mediaWGSL,/cellGrowth=\(1.-smoothstep\(.42,.94,deckCover\)\)/);
  assert.match(b.mediaWGSL,/vec4f\(cumulusH,h.zw\)/);
  const reads=s=>s.match(/\b(textureSampleLevel|textureLoad|weatherAt|shapeAt)\(/g);
  assert.deepEqual(reads(opening.mediaWGSL),reads(a.mediaWGSL));
  assert.deepEqual(reads(b.mediaWGSL),reads(a.mediaWGSL));
  for(const name of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(b[name].startsWith(b.mediaWGSL));
   const body=source=>source[name].slice(source.mediaWGSL.length);
   assert.equal(body(opening),body(a));
   if(name==='cloudMarchWGSL'){
    assert.match(body(b),/let jitter=\.435\+\.13\*stbn/);
    const march=body(b);
    assert.deepEqual(reads(march),reads(body(a)));
    const [,spread]=march.match(/let offset=\(jitter-.5\)\*([.\d]+)\*nearStep\*stride/);
    assert.ok(.13*(1+Number(spread))<1,'jitter must stay inside the first interval');
    assert.match(march,/nearStep=1.-smoothstep\(1600.,5600.,dist\)/);
    const sameTraversal=march.replace('.435+.13*stbn','.37+.26*stbn')
     .replace(/\/\/ Spread the same[^]*?let distanceM=dist\+offset;/,'let distanceM=dist;');
    const withoutLighting=sameTraversal
     .replace(/\/\/ Shade the fine folds[^]*?let foldGain=[^;]+;\n  /,'')
     .replace('*foldGain;',';');
    assert.equal(withoutLighting,body(a));
   }else assert.equal(body(b),body(a));
  }
 }
});

for(const crowns of [false,true])test('grouping redistributes low cells without thinning the whole weather map, crowns='+crowns,()=>{
 const {mediaWGSL}=cloudMarchSources(0,{regional:true,sculpt:true,groups:true,crowns});
 const [,a,b,c,d,cap]=mediaWGSL.match(/let spread=min\(vec2f\(([.\d]+),([.\d]+)\)\*vigour-vec2f\(([.\d]+),([.\d]+)\),([.\d]+)\*\(1.-field.rg\)\)/).map(Number);
 const data=readFileSync(new URL('../src/rendering/babylon/fields/weather.bin',import.meta.url));
 const packed=withCloudGroups({width:512,height:512,data}).data;
 // Measure the actual source fields before the regional envelope, guide
 // and ray march. A map threshold is not a prediction of sky coverage.
 const thresholds=[.45,.55,.65,.80,.92];
 const before=thresholds.map(()=>0),after=thresholds.map(()=>0);
 let total=0,adjusted=0,changed=0,weak=0,weakAfter=0;
 for(let i=0;i<data.length;i+=4){
  const r=data[i]/255,g=data[i+1]/255,v=packed[i+3]/255;
  const low=r*(1+Math.min(a*v-c,cap*(1-r)));
  const deep=g*(1+Math.min(b*v-d,cap*(1-g)));
  assert.ok(low>=0&&low<=1&&deep>=0&&deep<=1);
  total+=r+g;adjusted+=low+deep;
  if(v<.26){weak+=r+g;weakAfter+=low+deep;}
  changed+=Math.abs(low-r)+Math.abs(deep-g);
  for(let j=0;j<thresholds.length;j++){
   before[j]+=Math.max(r,g)>thresholds[j];
   after[j]+=Math.max(low,deep)>thresholds[j];
  }
 }
 if(crowns)assert.ok(weakAfter/weak<.72,'Retain the openings between strong cells');
 assert.ok(changed/total>.06);
 assert.ok(Math.abs(adjusted/total-1)<.03);
 assert.ok(after.every((n,j)=>Math.abs(n/before[j]-1)<.08));
});

test('the full range of crown growth keeps shell endpoints fixed and never folds a column',()=>{
 const {mediaWGSL}=cloudMarchSources(0,{regional:true,sculpt:true,groups:true});
 const [,lo,hi]=mediaWGSL.match(/let rise=smoothstep\(vec2f\(([.\d]+)\),vec2f\(([.\d]+)\),h.xy\)/);
 const [,up,down]=mediaWGSL.match(/let lift=([.\d]+)\*plumeStrength-([.\d]+)\*\(1.-vigour\)\*cellGrowth/);
 // The remapping is affine in lift, so both extrema bound every column.
 for(const lift of [-down,+up]){
  let last=-1;
  for(let i=0;i<=1000;i++){
   const h=i/1000,t=Math.max(0,Math.min(1,(h-lo)/(hi-lo)));
   const mapped=h-lift*t*t*(3-2*t)*h*(1-h);
   assert.ok(mapped>last);
   if(i===0||i===1000)assert.equal(mapped,h);
   last=mapped;
  }
 }
});

test('crown contrast stays within the interleaved colour filter without extra taps',()=>{
 const reads=s=>s.match(/texture(?:Load|SampleLevel)\([^;]+;/g);
 for(let tier=0;tier<4;tier++){
  const filter=(crowns,shadow=false,bands=true)=>temporalShader(shadow,tier,true,true,bands,crowns);
  const before=filter(false),after=filter(true);
  assert.equal(filter(true,true),filter(false,true));
  assert.equal(filter(true,false,false),filter(false,false,false));
  assert.deepEqual(reads(after),reads(before));
  assert.match(after,/rimSum\+=margin/);
  assert.match(after,/clamp\(sampleSum.rgb\+[^,]*residual,low.rgb,high.rgb\)/);
  assert.match(after,/smoothstep\(\.76,\.98,low.a\)/);
  assert.equal(after.slice(after.indexOf('let close=')),before.slice(before.indexOf('let close=')));
 }
});

test('extra lighting history requires a nearby opaque footprint and stable reprojection',()=>{
 for(let tier=0;tier<4;tier++){
  const source=temporalShader(false,tier,true,true,true,true);
  assert.match(source,/let interior=smoothstep\(\.76,\.98,low.a\)/);
  assert.match(source,/let stable=\(1.-smoothstep\(\.6,2.5,drift\)\)\*\(1.-smoothstep\(\.05,\.22,depthError\)\)/);
  const [,hold]=source.match(/let hold=([.\d]+)\*\(1.-distant\)\*interior\*stable\*smoothstep\(\.76,\.98,history.a\)/);
  assert.ok(+hold>0&&+hold<=.6);
  assert.match(source,/if\(distant<1. && interior>0. && history.a>.76\)\{\s*let drift=/);
  assert.match(source,/lit=mix\(fresh,bounded.rgb\*\(sampleSum.a\/max\(\.001,bounded.a\)\),hold\)/);
  assert.match(source,/let sharpened=vec4f\(lit,sampleSum.a\)\*\(coverage\/max\(\.0001,sampleSum.a\)\)/);
  assert.doesNotMatch(temporalShader(false,tier,true,true,true,false),/let hold=/);
 }
});

test('the final rim leaves air shafts unchanged and increases opacity monotonically',()=>{
 const source=readFileSync(new URL('../src/rendering/babylon/cloud-resolve.js',import.meta.url),'utf8');
 const [,cap,span,start,stop,weight]=source.match(/let nearRim=min\(alpha,([.\d]+)\)\+([.\d]+)\*smoothstep\(([.\d]+),([.\d]+),alpha\);\s*let nearCoverage=mix\(alpha,nearRim,([.\d]+)\)/).map(Number);
 let last=-1;
 for(let i=0;i<=1000;i++){
  const a=i/1000,t=Math.max(0,Math.min(1,(a-start)/(stop-start)));
  const rim=Math.min(a,cap)+span*t*t*(3-2*t);
  const coverage=a+weight*(rim-a);
  if(a<=.22||a===1)assert.equal(coverage,a);
  assert.ok(coverage>last&&coverage<=1);
  // A one per mille change in extinction must not jump across the rim.
  if(i>0)assert.ok(coverage-last<=.0013);
  assert.ok(Math.abs(coverage-a)<.04);
  last=coverage;
 }
});

test('reconstructed edges retain the shaft floor and replace most history in one Bayer cycle',()=>{
 const source=temporalShader(false,0,true,true,true,true);
 const [,threshold]=source.match(/let edge=smoothstep\(([.\d]+),[.\d]+,span.a\)/).map(Number);
 assert.ok(threshold>=.22);
 assert.match(source,/coverage=clamp\(centreA\+gain\*\(sampleSum.a-\.25\*surround\),low.a,high.a\)/);
 const [,linear,quadratic]=source.match(/let gain=edge\*mix\(([.\d]+)\*sampleSum.a\+([.\d]+)\*sampleSum.a\*sampleSum.a,1.,distant\);/).map(Number);
 // Even against a fully opaque neighbour a thin wisp retains most
 // of its measured opacity at the maximum edge response.
 for(const a of [.01,.08,.16,.25,.4]){
  const recovered=a+(linear+quadratic*a)*a*(a-1);
  assert.ok(recovered>=.67*a&&recovered<=a);
 }
 const [,floor,soft,sharp]=source.match(/let response=([.\d]+)\+mix\(([.\d]+),([.\d]+),rim\)/).map(Number);
 const [,xs,ys,ye]=source.match(/1\.-([.\d]+)\*d.x\*d.x-mix\(([.\d]+),([.\d]+),rim\)\*d.y\*d.y/).map(Number);
 for(let rim=0;rim<=1;rim+=.125){
  let remaining=1;
  for(const x of [0,.25,.5,.25])for(const y of [0,.25,.5,.25]){
   const weight=Math.max(0,1-xs*x*x-(ys+(ye-ys)*rim)*y*y);
   remaining*=1-floor-(soft+(sharp-soft)*rim)*weight**2;
  }
  assert.ok(remaining>.3&&remaining<.5);
 }
});

test('nearby cumulus adjustments fade back to the original distant sky in every stage',()=>{
 const composite=readFileSync(new URL('../src/rendering/babylon/cloud-resolve.js',import.meta.url),'utf8');
 assert.match(composite,/let rim=min\(alpha,.22\)\+.78\*smoothstep\(.31,.66,alpha\);\s*let farCoverage=mix\(alpha,rim,.90\)/);
 assert.match(composite,/distant=smoothstep\(1600.,5600.,range\);\s*let coverage=mix\(nearCoverage,farCoverage,distant\)/);
 for(let tier=0;tier<4;tier++){
  const shader=cloudMarchSources(tier,{regional:true,sculpt:true,groups:true,crowns:true});
  assert.match(shader.mediaWGSL,/1.-smoothstep\(1600.,5600.,distance\(p,uniforms.cameraPosition\)\)/);
  assert.match(shader.mediaWGSL,/mix\(density.xy,loose\*softness\*.66,fringe\),density.zw/);
  const history=temporalShader(false,tier,true,true,true,true);
  assert.match(history,/let distant=smoothstep\(1600.,5600.,z\)/);
  assert.match(history,/edge\*distant\)/);
  assert.match(history,/let contrast=mix\(1\.85,\.55,distant\);/);
  assert.match(history,/clamp\(sampleSum.rgb\+contrast\*residual,low.rgb,high.rgb\)/);
 }
});

test('sunlit folds use the existing low-cloud sample and cannot change opacity or far shading',()=>{
 for(let tier=0;tier<4;tier++){
  const {mediaWGSL:media,cloudMarchWGSL:eye,reflectedMarchWGSL:mirror}=
   cloudMarchSources(tier,{regional:true,sculpt:true,scatter:true,edges:true,groups:true,crowns:true});
  assert.equal(media.match(/textureSampleLevel\(detailVolume,/g).length,1);
  assert.match(media,/billow=smoothstep\(.60,.81,fine\)/);
  assert.match(media,/foldLight=select\(0.,fringe\*\(2.\*billow-1.\),lowOnly\)/);
  assert.match(media,/if\(closeCloud>0. && cellGrowth>0.\)/);
  assert.match(media,/fringe=closeCloud\*detail\*cellGrowth/);
  assert.match(eye,/facet=volume.z\*daylight\*sqrt\(exposed\)/);
  assert.equal(eye.match(/volume\.z/g).length,1);
  assert.doesNotMatch(mirror,/foldGain/);
  const [,k,b]=eye.match(/let foldGain=1\.\+([.\d]+)\*facet-([.\d]+)\*abs\(facet\)/).map(Number);
  assert.ok(1-k-b>0&&1+k-b<1.5&&k>b);
  // At zero exposure, night or beyond 5.6 km, neither the darkest
  // crease nor the brightest protrusion may shift the original light.
  for(const sign of [-1,1])for(const range of [0,1600,3600,5600,10000]){
   const t=Math.min(1,Math.max(0,(range-1600)/4000));
   for(const daylight of [0,1])for(const exposure of [0,.5,1]){
    const facet=sign*(1-t*t*(3-2*t))*daylight*Math.sqrt(exposure);
    const gain=1+k*facet-b*Math.abs(facet);
    if(!exposure||!daylight||range>=5600)assert.equal(gain,1);
    else assert.ok(Math.sign(gain-1)===sign);
   }
  }
 }
});
