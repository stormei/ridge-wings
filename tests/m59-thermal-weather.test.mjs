import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';
import {nativeDensity,vanillaDensityWGSL} from '../src/rendering/babylon/vanilla-clouds.js';

test('M59 samples advected moisture and supply independently of previous geometric lobes',t=>{
 const field=createThermalCloudField({size:41,span:4100,weatherOnly:true});
 const guide=new Uint8Array(41*41*4);
 t.after(()=>field.dispose());
 const source=Object.freeze({x:0,z:0,cloud:.6,cloudSupply:.8,base:1550,cloudTop:2350,
  cloudShear:{x:300,z:-200},cloudRadius:1000});
 const draw=(s,x=0)=>field.update([s],{x,z:0},1450,guide);
 const pixel=(x,z)=>Array.from(guide.slice(4*(z*41+x),4*(z*41+x+1)));
 draw(source);
 const original=guide.slice();
 const base=pixel(20,20),upper=pixel(23,18);
 assert.deepEqual(base.slice(1),[153,100,204]);
 assert.ok(base[0]<153&&upper[0]===153&&upper[1]<153);
 draw({...source,cloudLobe:.72});
 assert.deepEqual(guide,original);
 draw(source,100);
 assert.deepEqual(pixel(19,20),base);
 draw({...source,cloudSupply:0});
 assert.deepEqual(pixel(20,20),[...base.slice(0,3),0]);
 draw({...source,cloud:0});
 assert.ok(guide.every(v=>v===0));
 draw({...source,cloudTop:1550});
 assert.ok(guide.every(v=>v===0));
});

test('M59 preserves Vanilla erosion and changes only low-level weather before density',()=>{
 const thermal=nativeDensity(true);
 assert.equal(thermal.slice(thermal.indexOf('let body=')),vanillaDensityWGSL.slice(vanillaDensityWGSL.indexOf('let body=')));
 assert.match(thermal,/cover=vec4f\(saturate\(cover.xy.*cover.zw\)/);
 assert.doesNotMatch(vanillaDensityWGSL,/flightGuide/);
});

test('M59 preserves native marching with a bounded diffuse return in the eye and mirror',()=>{
 execFileSync(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  globalThis.location={search:'?location=bjorli'};
  const {thermalWeather,cloudVolumes}=await import('./src/rendering/babylon/soaring-daylight.js');
  assert.ok(thermalWeather&&!cloudVolumes);
  const {cloudMarchSources}=await import('./src/rendering/babylon/clouds-wgsl.js');
  for(let i=0;i<4;i++){
   const sky=cloudMarchSources(i,{thermal:true}),native=cloudMarchSources(i,{vanilla:true});
   assert.match(sky.mediaWGSL,/textureSampleLevel\\(flightGuide/);
   assert.doesNotMatch(sky.mediaWGSL,/bankVolume|parcelGuide|plumeH/);
   for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
    const source=sky[pass];
    assert.ok(source.includes(sky.mediaWGSL));
    assert.ok(source.includes('let baseRadiance=radiance+diffuse'));
    assert.ok(source.includes('let returnLight=daylight*underside*'));
    assert.ok(source.includes('let litVolume=baseRadiance*'));
    assert.ok(!native[pass].includes('baseRadiance'));
    const withoutFill=source.slice(0,source.indexOf('// Diffuse return below'))+
     source.slice(source.indexOf('// Open upper faces')).replace('let litVolume=baseRadiance','let litVolume=radiance');
    assert.ok(source.indexOf('let backlit=')<source.indexOf('var depthM='));
    assert.equal(withoutFill.replace(' let backlit=smoothstep(.44,.99,cosine);','')
     .replace(sky.mediaWGSL,native.mediaWGSL),native[pass]);
   }
  }`]);
});

test('ridge condensation preserves a neighbouring thermal and has no invented growth',t=>{
 const field=createThermalCloudField({size:41,span:4100,weatherOnly:true});
 t.after(()=>field.dispose());
 const guide=new Uint8Array(41*41*4);
 const common={base:1200,z:0,cloudRadius:520,cloud:.8};
 const ridge={...common,x:-1000,kind:'ridge',cloudTop:1450};
 const growing={...common,x:1000,cloudSupply:1,cloudTop:2000};
 const at=x=>guide.slice((20*41+x)*4,(20*41+x+1)*4);
 assert.equal(field.update([ridge,growing],{x:0,z:0},1450,guide),2);
 assert.deepEqual([...at(10)],[204,204,31,204]);
 assert.deepEqual([...at(30)],[204,204,100,255]);
 field.update([],{x:0,z:0},1450,guide);
 assert.ok(guide.every(v=>v===0));
});
