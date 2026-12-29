import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {CreatePlaneVertexData} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
const plane=size=>new Geometry('water',scene,CreatePlaneVertexData({size}));
import {labShader,LabSurface} from '../src/scenery/water/lab-surface.js';
let scene;
test.beforeEach(()=>{scene=new Scene(new NullEngine());});
test.afterEach(()=>scene.getEngine().dispose());
import assert from 'node:assert/strict';
import {createShowcaseFjord} from '../src/showcase/showcase-fjord.js';
import {WaterSystem} from '../src/scenery/water/WaterSystem.ts';
import {FJORD_ENVIRONMENT,waterWindEnergy,whitecapStrength} from '../src/scenery/water/WaterEnvironment.ts';
import {createShorelineImageryBlend} from '../src/scenery/terrain/shoreline-imagery-blend.js';
import {installReflectionDiagnostic} from '../src/scenery/water/reflection-diagnostic.js';
import {createWaterReflectionComposite} from '../src/showcase/showcase-water-reflection.js';
import {ADVANCED_UNIFORMS} from '../src/scenery/water/AdvancedWater.ts';
import {REFERENCE_UNIFORMS,REFERENCE_ROUGHNESS} from '../src/scenery/water/ReferenceWater.ts';
import {normalizeWaterTuning,WATER_CONTROLS,loadWaterDefault,WATER_DEFAULT_KEY,resolveWaterSelection,syncSharedWaterPresets,loadWaterPresets} from '../src/scenery/water/WaterTuning.ts';

test('a browser with empty storage loads named presets from the shared project',async()=>{
 const oldStorage=globalThis.localStorage,oldFetch=globalThis.fetch,store=new Map();
 try{
  globalThis.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const preset={version:1,name:'My fjord water2',mode:'reference',tuning:normalizeWaterTuning({coarse:1.85})};
  globalThis.fetch=async()=>({ok:true,json:async()=>({version:1,presets:[preset],default:preset})});
  await syncSharedWaterPresets();assert.equal(loadWaterPresets()[0].name,preset.name);
  assert.equal(resolveWaterSelection('preset:My%20fjord%20water2').tuning.coarse,1.85);
  assert.equal(loadWaterDefault().name,preset.name);
 }finally{globalThis.fetch=oldFetch;if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;}
});

test('saved menu option resolves custom tuning; built-in choices reset it',()=>{
 const saved={name:'My fjord',mode:'reference',tuning:normalizeWaterTuning({coarse:1.75,shoreWidth:80})};
 assert.equal(resolveWaterSelection('saved',saved).tuning.coarse,1.75);
 assert.equal(resolveWaterSelection('saved',saved).mode,'reference');
 assert.equal(resolveWaterSelection('reference',saved).tuning.coarse,1);
 assert.equal(resolveWaterSelection('saved',null).mode,'reference');
 assert.equal(resolveWaterSelection('preset:My%20fjord',null,[saved]).tuning.coarse,1.75);
 const bundled=resolveWaterSelection('fjord-tuned',null,[]);
 assert.equal(bundled.mode,'reference');assert.equal(bundled.tuning.coarse,1.75);
 assert.equal(bundled.tuning.shoreWidth,80);assert.equal(bundled.tuning.waveSize,1.55);
});

test('water editor validates tuning and versioned gameplay defaults',()=>{
 assert.equal(normalizeWaterTuning({coarse:99,fine:NaN}).coarse,2);
 assert.equal(normalizeWaterTuning({fine:NaN}).fine,1);
 const previous=globalThis.localStorage;
 try{
  globalThis.localStorage={getItem:key=>key===WATER_DEFAULT_KEY?JSON.stringify({version:1,mode:'reference',tuning:{coarse:1.4}}):null};
  assert.equal(loadWaterDefault().tuning.coarse,1.4);
  const material=new LabSurface(scene),system=new WaterSystem(material,new Vector3(0,1,0));
  system.setMode('reference');const shader=makeShader();material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.we_coarse.value,1.4);
  system.setTuning({coarse:1.6});assert.equal(shader.uniforms.we_coarse.value,1.6);
  for(const k of Object.keys(WATER_CONTROLS))assert.ok(shader.uniforms['we_'+k]);
  assert.equal(shader.uniforms.we_depth.value,80);
  assert.equal(shader.uniforms.we_patchEvolution.value,0);
  assert.ok(shader.fragmentShader.includes('p/=we_waveSize'));
  assert.ok(shader.fragmentShader.includes('rwClusterGain*we_sunStrength'));
  assert.ok(shader.fragmentShader.indexOf('uniform float we_fine;')<shader.fragmentShader.indexOf('a.xy*=we_fine'));
  system.dispose();
  globalThis.localStorage={getItem:()=>'{bad'};assert.equal(loadWaterDefault(),null);
 }finally{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;}
});

test('Lab distance filtering retains resolved bands and transfers subpixel variance',()=>{
 for(const source of [ADVANCED_UNIFORMS,REFERENCE_UNIFORMS]){
  assert.ok(source.includes('textureGrad(field,warped+fjordTilePhase(v0),dx,dy)'));
  assert.ok(source.includes('vec2 dx=dFdx(warped),dy=dFdy(warped)'));
  assert.ok(source.includes('fjordUntiledMoments(rwSpectrum,p/rwDomain)'));
  assert.ok(source.includes('fjordUntiledMoments(rwSpectrumB,p/rwDomainB'));
  assert.ok(source.includes('b.xy*=1.30;b.zw*=1.69;'));
  assert.ok(!source.includes('a.xy*='));
  assert.ok(source.includes('max(0.,a.z-dot(a.xy,a.xy))'));
  assert.ok(source.includes('max(0.,b.z-dot(b.xy,b.xy))'));
  assert.ok(!source.includes('nearResolved'));
  assert.ok(!source.includes('farResolved'));
 }
 // Broad wind zones continue to modulate unresolved energy, not just normals.
 assert.ok(REFERENCE_ROUGHNESS.includes('rwLocalAmplitude*rwLocalAmplitude'));
 assert.ok(REFERENCE_ROUGHNESS.includes('.026*rwEnergy*rwEnergy+rwLost'));
 assert.ok(REFERENCE_ROUGHNESS.includes('rwWind*mix(.30,1.85,rwPatch)'));
 assert.ok(REFERENCE_ROUGHNESS.includes('.65*rwBroad+.35*rwSmall'));
});

test('separated reflection allocates only for opted-in water and restores Standard',async()=>{
 const water=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},()=>null,{geometry:plane(10)});
 await water.ready;
 const system=new WaterSystem(water.mesh.material,new Vector3(0,1,0));
 let shader=makeShader();water.mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.fjordSeparatedReflection.value,0);
 system.setMode('reference');shader=makeShader();water.mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.fjordSeparatedReflection.value,1);
 assert.ok(shader.fragmentShader.includes('rwReflected-terrainLayer.rgb'));
 assert.ok(shader.fragmentShader.includes('rwExtinction*we_depth'));
 assert.ok(shader.fragmentShader.includes('float localCoverage=coverage;'));
 assert.ok(shader.fragmentShader.includes('fjordReflectionInverseVP*vec4'));
 assert.ok(shader.fragmentShader.includes('rwWaveRay*rwRayDistance'));
 assert.ok(!shader.fragmentShader.includes('float coverageLod='));
 const texture=shader.uniforms.fjordTerrainReflection.value;
 system.setMode('standard');assert.equal(shader.uniforms.fjordSeparatedReflection.value,0);
 assert.notEqual(shader.uniforms.fjordTerrainReflection.value,texture);system.dispose();water.dispose();
});
test('terrain pyramid preserves premultiplied coverage and restores render target',()=>{
 const composite=createWaterReflectionComposite(scene,32);const old={name:'original'};let current=old;const passes=[];
 const renderer={draw(material){
  passes.push(material.uniforms.terrainOnly.value);
  assert.ok(material.fragmentShader.includes('vec4(base*terrain,terrain)'));
 }};
 composite.render(renderer,null,null,null);assert.deepEqual(passes,[0]);
 composite.setSeparated(true);passes.length=0;composite.render(renderer,null,null,null);
 assert.deepEqual(passes,[0,1]);assert.equal(current,old);
 assert.equal(composite.terrainTexture.getInternalTexture().generateMipMaps,true);
 composite.setSeparated(false);assert.equal(composite.terrainTexture,null);composite.dispose();
});

test('opt-in flat reflection diagnostic survives all water modes and can be disabled',async()=>{
 const water=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},()=>null,{geometry:plane(10)});
 await water.ready;
 const material=water.mesh.material,system=new WaterSystem(material,new Vector3(0,1,0));
 const diagnostic=installReflectionDiagnostic(material);
 for(const mode of ['standard','realistic','advanced','reference']){
  system.setMode(mode);
  const shader=makeShader();material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('textureLod(fjordReflection,diagnosticUv,0.)'));
  assert.ok(shader.fragmentShader.includes('if(waterReflectionDiagnostic<.5)'));
  assert.ok(material.customProgramCacheKey().endsWith('-reflection-diagnostic'));
  diagnostic.setMode(0);assert.equal(shader.uniforms.waterReflectionDiagnostic.value,0);
  diagnostic.setMode(3);assert.equal(shader.uniforms.waterReflectionDiagnostic.value,3);
 }
 system.dispose();water.dispose();
});

const makeShader=()=>(labShader());
test('whitecaps start above 12 knots and increase smoothly to 28 knots',()=>{
 for(const knots of [0,7,12])assert.equal(whitecapStrength(knots*.514444),0);
 assert.equal(whitecapStrength(NaN),0);
 let previous=0;
 for(let knots=13;knots<=28;knots++){
  const strength=whitecapStrength(knots*.514444);assert.ok(strength>previous);assert.ok(strength<=1);previous=strength;
 }
 assert.equal(whitecapStrength(40*.514444),1);
});
test('advanced is opt-in, releases its targets and restores realistic domains',()=>{
 const system=new WaterSystem(new LabSurface(scene),new Vector3(0,1,0));
 let draws=0;const targets=new Set();
 scene.getEngine().getCaps().textureHalfFloatRender=true;
 const renderer={scene,draw(pass,target){draws++;targets.add(target);}};
 system.update(0,renderer);assert.equal(draws,0);
 system.setMode('advanced');system.update(1,renderer);assert.equal(draws,32);assert.ok(targets.size===4);
 let disposed=0;for(const t of targets)t.onDisposeObservable.add(()=>disposed++);
 system.setMode('realistic');assert.equal(disposed,4);system.update(2,renderer);assert.equal(draws,64);
 system.setMode('standard');system.update(3,renderer);assert.equal(draws,64);system.dispose();
});
test('standard round trip restores byte-identical shader and material colour',async()=>{
 const water=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},()=>null,{geometry:plane(10)});
 await water.ready;
 const material=water.mesh.material,before=makeShader();material.onBeforeCompile(before);
 const colour=material.color.toGammaSpace(true).toHexString(),key=material.customProgramCacheKey();
 const system=new WaterSystem(material,new Vector3(1,1,0).normalize());
 let after=makeShader();material.onBeforeCompile(after);
 assert.equal(after.fragmentShader,before.fragmentShader);assert.equal(material.customProgramCacheKey(),key);
 system.setMode('realistic');after=makeShader();material.onBeforeCompile(after);
 assert.ok(after.fragmentShader.includes('float rwFresnel'));
 assert.ok(after.fragmentShader.includes('rwScattering/rwExtinction'));
 assert.ok(!after.fragmentShader.includes('bodyReturn=mix'));
 assert.ok(!after.fragmentShader.includes('for(int wave='));
 assert.ok(after.fragmentShader.includes('rwSolar=step'));
 assert.ok(after.fragmentShader.includes('rwGlintLight.directSpecular,rwGlintWeight'));
 assert.ok(after.fragmentShader.includes('smoothstep(1.,5.,rwFootprint)'));
 assert.ok(after.fragmentShader.includes('rwGlintVariance'));
 assert.ok(after.fragmentShader.includes('rwSkyWave-rwSkyFlat'));
 assert.ok(after.fragmentShader.includes('rwAwayFromSun*rwSkyResolved'));
 system.setSkyDetailEnabled(false);assert.equal(after.uniforms.rwSkyDetail.value,0);
 system.setSkyDetailEnabled(true);assert.equal(after.uniforms.rwSkyDetail.value,1);
 assert.ok(after.fragmentShader.includes('rwBefore+(reflectedLight.directSpecular-rwBefore)*rwClusterGain'));
 assert.ok(after.fragmentShader.includes('1.-smoothstep(.25,1.,rwClusterFootprint)'));
 assert.ok(after.fragmentShader.includes('rwDomainP=rwPatchP+rwWarp*1.6'));
 assert.ok(after.fragmentShader.includes('rwSpectral.xy*rwLocalAmplitude'));
 assert.ok(!after.fragmentShader.includes('rwNormalGain'));
 assert.ok(!after.fragmentShader.includes('turnB'));
 assert.ok(after.fragmentShader.includes('texture2D(rwSpectrumB'));
 assert.ok(after.fragmentShader.includes('vec4 rwSpectral=rwWaveSample(rwP)'));
 assert.ok(after.fragmentShader.includes('dot(weights*weights,variance)'));
 assert.ok(after.fragmentShader.includes('rwReflected*rwF,rwValid)*rwCoherence'));
 const priorSource=after.fragmentShader;
 system.setMode('reference');after=makeShader();material.onBeforeCompile(after);
 assert.ok(after.fragmentShader.includes('vec2(850.,300.)'));
 assert.ok(after.fragmentShader.includes('slope*=.95;variance*=.9025;'));
 assert.ok(after.fragmentShader.includes('if(rwWhitecaps>0.)'));
 system.setMode('realistic');after=makeShader();material.onBeforeCompile(after);
 assert.equal(after.fragmentShader,priorSource);
 // The aerial coherence correction must not attenuate direct sun glitter.
 assert.ok(after.fragmentShader.includes('outgoingLight=we_body*rwBody*(1.-rwF)+reflectedLight.directSpecular'));
 assert.ok(Math.abs(after.uniforms.rwSunDirection.value.length()-1)<1e-12);
 const realisticSource=after.fragmentShader;
 const optics=after.uniforms.rwScattering.value.asArray();
 system.setMode('advanced');after=makeShader();material.onBeforeCompile(after);
 assert.ok(after.fragmentShader.includes('fjordUntiledMoments(rwSpectrum'));
 assert.ok(after.fragmentShader.includes('if(rwWhitecaps>0.)'));
 assert.ok(!realisticSource.includes('foamCover'));
 assert.ok(after.fragmentShader.includes('slope*=1.25;variance*=1.5625'));
 assert.ok(!after.fragmentShader.includes('for(int layer=0'));
 assert.deepEqual(after.uniforms.rwScattering.value.asArray(),optics.map(v=>v*.85));
 assert.ok(after.fragmentShader.includes('rwReflected*rwF,rwValid)*rwCoherence'));
 system.setMode('realistic');after=makeShader();material.onBeforeCompile(after);
 assert.deepEqual(after.uniforms.rwScattering.value.asArray(),optics);
 assert.equal(after.fragmentShader,realisticSource);
 system.setMode('standard');after=makeShader();material.onBeforeCompile(after);
 assert.equal(after.fragmentShader,before.fragmentShader);assert.equal(material.color.toGammaSpace(true).toHexString(),colour);
 assert.equal(material.customProgramCacheKey(),key);
 water.dispose();
});
test('shoreline hook stays composed through mode changes',async()=>{
 const water=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},()=>null,{geometry:plane(10)});
 await water.ready;const system=new WaterSystem(water.mesh.material,new Vector3(0,1,0));
 const shore=createShorelineImageryBlend(water.mesh.material);
 for(const mode of ['standard','realistic','advanced','reference','standard']){
  system.setMode(mode);const shader=makeShader();water.mesh.material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.shorePhoto);assert.ok(shader.fragmentShader.includes('shoreUnderwaterColour'));
 }
 shore.dispose();water.dispose();
});
test('wind response is bounded, sheltered and smoothly updated',async()=>{
 assert.equal(waterWindEnergy({windSpeedMps:0,windDirectionDeg:0},FJORD_ENVIRONMENT),0);
 assert.equal(waterWindEnergy({windSpeedMps:10,windDirectionDeg:0},{...FJORD_ENVIRONMENT,shelterFactor:1}),0);
 const short=waterWindEnergy({windSpeedMps:10,windDirectionDeg:0},{...FJORD_ENVIRONMENT,fetchMeters:100});
 assert.ok(short<waterWindEnergy({windSpeedMps:10,windDirectionDeg:0},FJORD_ENVIRONMENT));
 const material=new LabSurface(scene);const system=new WaterSystem(material,new Vector3(0,1,0));
 system.setMode('realistic');const shader=makeShader();material.onBeforeCompile(shader);
 const old=shader.uniforms.rwWind.value;system.setWeather(30,90);system.update(1);system.update(1.1);
 assert.ok(shader.uniforms.rwWind.value>old);assert.ok(shader.uniforms.rwWind.value<old+.1);
 material.dispose();
});
