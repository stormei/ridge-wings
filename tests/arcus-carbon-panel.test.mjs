import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {FlightMaterial} from './flight-part-fixture.mjs';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {createArcusCarbonPanel} from '../src/aircraft/arcus/arcus-carbon-panel.js';import {createArcusCockpitFinish} from '../src/aircraft/arcus/arcus-s-finish.js';import {arcusInstrumentLayout} from '../src/aircraft/arcus/arcus-instrument-finish.js';
test('satin carbon uses one deterministic filtered non-colour 256px twill tile',()=>{
 const a=createArcusCarbonPanel(),b=createArcusCarbonPanel();assert.deepEqual(a.image.data,b.image.data);assert.equal(a.image.width,256);assert.equal(a.gammaSpace,false);assert.equal(a.wrapU,Constants.TEXTURE_WRAP_ADDRESSMODE);assert.equal(a.samplingMode,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);assert(a.generateMipmaps);assert(a.arcusCarbon);
 const d=a.image.data,orientations=new Set(),reflectance=new Set();for(let i=0;i<d.length;i+=4){orientations.add(d[i+1]);reflectance.add(d[i+3]);assert(d[i]>=50&&d[i]<=190);assert(d[i+2]>90&&d[i+2]<160);}assert.equal(orientations.size,2);assert(reflectance.size>30);a.dispose();b.dispose();
});
test('both panels share a restrained carbon finish without replacing original maps; padded coaming remains a distinct soft material',()=>{
 const finish=createArcusCockpitFinish(),normal=fixture.texture(),ao=fixture.texture(),roughness=fixture.texture(),tiles=new Set();
 for(const seat of[0,1])for(let patch=0;patch<2;patch++){
  const m=new FlightMaterial({surface:'coated',name:'Panel | graphite',normalMap:normal,aoMap:ao,roughnessMap:roughness});Object.assign(m.userData,{arcusInstrumentRole:'panel',arcusInstrumentSeat:seat,arcusInstrumentLayout:arcusInstrumentLayout(seat),arcusAsiPanelMatrix:Matrix.Identity()});finish.apply(m);
  const s={uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader};m.onBeforeCompile(s);tiles.add(s.uniforms.uAsiPowderPaint.value);
  assert(s.uniforms.uAsiPowderPaint.value.arcusCarbon);assert(s.fragmentShader.includes('vAsiPaintPoint.xy/.0096'));assert(s.fragmentShader.includes('arcusSurfaceResolved'));assert(m.clearcoat>.3&&m.clearcoat<.5);assert(m.roughness<.5);assert.equal(m.normalMap,normal);assert.equal(m.aoMap,ao);assert.equal(m.roughnessMap,roughness);m.dispose();
 }
 const rim=new FlightMaterial({surface:'coated',name:'Coaming | padded charcoal wrap'});finish.apply(rim);assert.equal(rim.clearcoat,0);assert(rim.roughness>=.65&&rim.roughness<=.75);assert.equal(rim.metalness,0);assert(rim.color.r>rim.color.b);assert.equal(rim.emissiveIntensity,1);assert.equal(rim.emissive.toHexString(),'#000000');assert.equal(tiles.size,1);let released=0;[...tiles][0].onDisposeObservable.add(()=>released++);finish.dispose();assert.equal(released,1);rim.dispose();normal.dispose();ao.dispose();roughness.dispose();
});
