import test from 'node:test';
import assert from 'node:assert/strict';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';

const source=Object.freeze({x:0,z:0,base:1400,cloudTop:2100,cloud:.72,cloudSupply:.91,
 cloudRadius:820,cloudAngle:.34,cloudAspect:1.3,cloudLobe:.42,cloudShear:Object.freeze({x:320,z:0})});
function fixture(t){
 const field=createThermalCloudField({size:65,span:6500,weatherOnly:true});
 t.after(()=>field.dispose());
 return (s=source,x=0,plumes=true)=>{
  const bytes=new Uint8Array(65*65*4);
  field.update([s],{x,z:0},1000,bytes,plumes);
  return bytes;
 };
}
test('M60 is deterministic across camera shifts and respects the source ceiling',t=>{
 const draw=fixture(t),a=draw(),shift=draw(source,100);
 assert.deepEqual(a,draw());
 assert.notDeepEqual(a,draw({...source,cloudLobe:.67}));
 assert.ok(a.some(Boolean));
 for(let i=0;i<a.length;i+=4){
  assert.ok(a[i+2]<=179);
  if(i%260>=4)assert.deepEqual(a.subarray(i,i+4),shift.subarray(i-4,i));
 }
 assert.ok(!draw({...source,cloud:0}).some(Boolean));
 assert.ok(!draw({...source,cloudTop:1400}).some(Boolean));
});
test('M60 shear displaces crowns independently of the base and supply',t=>{
 const draw=fixture(t),a=draw(),b=draw({...source,cloudShear:{x:-320,z:0}});
 const channel=(data,n)=>data.filter((_,i)=>i%4===n);
 assert.notDeepEqual(channel(a,0),channel(b,0));
 for(const n of [1,3])assert.deepEqual(channel(a,n),channel(b,n));
 assert.ok(!channel(draw({...source,cloudSupply:0}),3).some(Boolean));
 const ridge=draw({...source,cloudSupply:undefined});
 assert.deepEqual(channel(ridge,1),channel(ridge,3));
 assert.deepEqual(draw(source,0,false),draw({...source,cloudLobe:.67},0,false));
});
test('M60 turrets share a connected basal footprint across source seeds',t=>{
 const draw=fixture(t),size=65;
 for(let seed=0;seed<64;seed++){
  const field=draw({...source,cloudLobe:seed/64});
  const base=field.filter((_,i)=>i%4===1);
  // Flood the central shelf at one quarter of full moisture. The
  // source is centred with clear air on every side of this fixture.
  const stack=[32*size+32];
  assert.ok(base[stack[0]]>=64);
  while(stack.length){
   const i=stack.pop();
   if(base[i]<64)continue;
   base[i]=0;
   stack.push(i-1,i+1,i-size,i+size);
  }
  assert.ok(!base.some(v=>v>=64),'detached base for seed '+seed);
 }
});

test('M60 keeps overlapping projections but rejects cuts and extreme zoom',async()=>{
 globalThis.location={search:'?location=bjorli'};
 const {compatiblePlumeView}=await import('../src/rendering/babylon/cloud-resolve.js');
 assert.equal(compatiblePlumeView(0,58,1),false);
 assert.equal(compatiblePlumeView(58,52,.999),true);
 assert.equal(compatiblePlumeView(52,58,.999),true);
 assert.equal(compatiblePlumeView(58,58,.5),false);
 assert.equal(compatiblePlumeView(58,20,1),false);
 assert.equal(compatiblePlumeView(20,58,1),false);
});
test('M60 uses one shared convective volume for camera, reflection and shadow',async()=>{
 globalThis.location={search:'?location=bjorli'};
 const {cloudMarchSources}=await import('../src/rendering/babylon/clouds-wgsl.js');
 for(let tier=0;tier<4;tier++){
  const m=cloudMarchSources(tier,{plumes:true}),old=cloudMarchSources(tier,{thermal:true});
  assert.doesNotMatch(m.mediaWGSL,/base.y\+=fullDepth|bankVolume/);
  assert.match(m.mediaWGSL,/let level=h.y/);
  assert.match(old.mediaWGSL,/base.y\+=fullDepth/);
  for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(m[key].includes(m.mediaWGSL));
   if(key==='reflectedMarchWGSL'){
    assert.equal(m[key].replace(m.mediaWGSL,''),old[key].replace(old.mediaWGSL,''));
   }else{
    assert.match(m[key],/dist=entry;/);
    assert.ok(m[key].includes('dist+stride*(.20+.60*fract(phaseNoise+i*.61803399))'));
    for(const token of ['stbn(','media(','sunlight(','i<count','stepSize=min(']){
     assert.equal(m[key].split(token).length,old[key].split(token).length);
    }
   }
  }
 }
});

test('M60 regional breakup and crown detail reuse existing texture reads',async()=>{
 const {plumeDensityWGSL:s}=await import('../src/rendering/babylon/plume-density.js');
 for(const name of ['localWeather','flightGuide','detailVolume']){
  assert.equal(s.split('textureSampleLevel('+name+',').length-1,1);
 }
 assert.match(s,/let cluster=smoothstep\([^;]+field\.a\)/);
 assert.match(s,/let fine=detail\*\(grain-/);
 // The early exit must include even the brightest possible shape and grain.
 const bound=Number(s.match(/level>=ceiling\+([.\d]+)/)[1]);
 assert.ok(bound>=.055+.72*((1-.8)+.14*(1-.73)));
 assert.ok(!s.includes('cameraPosition'));
});

test('M60 filters dense cloud colour within the existing Bayer sample budget',async()=>{
 const {temporalShader}=await import('../src/rendering/babylon/cloud-temporal.js');
 const shader=(plumes,shadow=false,bands=true,crowns=true)=>
  temporalShader(shadow,2,true,true,bands,crowns,plumes);
 const standard=shader(false),filtered=shader(true);
 assert.doesNotMatch(standard,/diagonal/);
 assert.match(filtered,/diagonal\+=side\.x\*side\.y\*rgba/);
 assert.match(filtered,/hold=max\(stable\*denseHold,\.56\*tracked\)/);
 assert.match(filtered,/tracked=rimWeight\*stable\*smoothstep\(\.01,\.12,history.a\)/);
 assert.doesNotMatch(filtered,/let centreA=/);
 assert.match(standard,/let centreA=/);
 assert.match(filtered,/mix\(bounded,sharpened,update\)/);
 assert.deepEqual(filtered.match(/texture(?:Load|SampleLevel)\(\w+/g),
  standard.match(/texture(?:Load|SampleLevel)\(\w+/g));
 for(const args of [[true],[false,false],[false,true,false]]){
  assert.equal(shader(true,...args),shader(false,...args));
 }
});

test('thermal composite uses reconstructed alpha once and keeps legacy views intact',async()=>{
 const {cloudCompositeShader}=await import('../src/rendering/babylon/cloud-resolve.js');
 const thermal=cloudCompositeShader(true,true,true);
 const legacy=cloudCompositeShader(false,true,true);
 assert.match(thermal,/let coverage=alpha;/);
 assert.doesNotMatch(thermal,/farCoverage|nearRim/);
 assert.match(legacy,/farCoverage/);
 assert.deepEqual(thermal.match(/textureSampleLevel\(\w+/g),legacy.match(/textureSampleLevel\(\w+/g));
 for(const args of [[false,false],[true,false]]){
  assert.equal(cloudCompositeShader(true,...args),cloudCompositeShader(false,...args));
 }
});

test('M60 steepens settled opacity without changing shaft-only light, depth or read count',async()=>{
 const {cloudCompositeShader}=await import('../src/rendering/babylon/cloud-resolve.js');
 const plain=cloudCompositeShader(true,true,true);
 const plumes=cloudCompositeShader(true,true,true,false,true);
 assert.equal(plain.split('let distant=')[0],plumes.split('let distant=')[0]);
 assert.equal(plumes.match(/textureSampleLevel/g).length,2);
 assert.match(plumes,/let t=saturate\(\(alpha-\.22\)\/\.78\)/);
 const [,near,falloff]=plumes.match(/let coverage=alpha\+\(([.\d]+)-([.\d]+)\*distant\)\*t\*\(1\.-t\)\*\(2\.\*t-1\.\)/);
 // Below .78 the minimum slope at either end is positive.
 assert.ok(+near<.78&&+near>+falloff&&+falloff>=0);
});

test('M60 tracks cloud motion at silhouettes at the original texture budget',async()=>{
 const {temporalShader}=await import('../src/rendering/babylon/cloud-temporal.js');
 const reads=shader=>shader.match(/texture(?:Load|SampleLevel)\(\w+/g);
 for(const tier of [0,1,2,3]){
  const filter=(tracked,plumes)=>temporalShader(false,tier,true,true,true,true,true,tracked,plumes);
  const m60=filter(false,true);
  assert.match(m60,/confidenceWeight=linearWeight\.x\*linearWeight\.y\*\(\.09\+rgba.a\)/);
  assert.match(m60,/motionSum\+=confidenceWeight\*metrics\.yz/);
  assert.match(m60,/motionSum\/=motionWeight/);
  assert.doesNotMatch(m60,/minFlow|maxFlow/);
  assert.deepEqual(reads(m60),reads(filter(false,false)));
 }
});

test('new plume sites enter progressively, expire and never write simulation state',async()=>{
 const {createPlumeTransition}=await import('../src/rendering/clouds/plume-guide.js');
 const step=createPlumeTransition(),a=Object.freeze({...source,id:'a'}),b=Object.freeze({...source,id:'b',cloudLobe:.9});
 const origin={x:0,z:0};
 assert.deepEqual(step([a],origin,0),[a]);
 const [still,newborn]=step([a,b],origin,.5);
 assert.equal(still,a);
 assert.ok(newborn.cloud>0&&newborn.cloud<b.cloud);
 assert.equal(newborn.cloudSupply,newborn.cloud);
 const tail=step([b],origin,1).find(c=>c.id==='a');
 assert.equal(tail.cloudSupply,0);
 assert.ok(tail.cloud<a.cloud);
 assert.deepEqual(step([b],origin,1.5),[b]);
 assert.deepEqual(step([a],{x:3000,z:0},2),[a]);
 step(null);
 assert.deepEqual(step([b],origin,2.5),[b]);
});

test('equal thermal inputs produce distinct silhouettes with a shared base anchor',t=>{
 const draw=fixture(t),peaks=[],centres=[];
 for(let k=0;k<16;k++){
  const data=draw({...source,cloudLobe:k/16,cloudShear:{x:0,z:0}});
  const centre=(32*65+32)*4;
  assert.ok(data[centre+1]>=Math.floor(source.cloud*255));
  centres.push(data[centre+2]);
  peaks.push(Math.max(...data.filter((_,i)=>i%4===2)));
 }
 assert.ok(new Set(centres).size>8);
 assert.ok(Math.max(...peaks)-Math.min(...peaks)>20);
});

test('thermal motion tracks the jittered grid without selecting a different nearest ray',async()=>{
 const {temporalShader,frameOffset}=await import('../src/rendering/babylon/cloud-temporal.js');
 const shader=temporalShader(false,0,true,true,true,true,true);
 assert.match(shader,/motionSum\+=linearWeight.x\*linearWeight.y\*metrics.yz/);
 assert.match(shader,/let prev=uv-motionSum/);
 assert.doesNotMatch(shader,/metrics.x<front.x/);
 // An affine camera flow should reconstruct to the same velocity on
 // every phase, including the row and column across the block boundary.
 const flow=(x,y)=>3.6+.023*x-.07*y;
 for(let i=0;i<16;i++){
  const [x,y]=frameOffset(i);
  const u=(4-x)%4,v=(4-y)%4;
  let speed=0;
  for(let k=0;k<4;k++){
   const dx=k%2,dy=k>>1;
   speed+=(dx?u/4:1-u/4)*(dy?v/4:1-v/4)*flow(4*dx-u,4*dy-v);
  }
  assert.ok(Math.abs(speed-flow(0,0))<1e-12);
 }
});
