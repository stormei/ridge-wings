import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';

globalThis.location={search:'?location=molde'};
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('both projection layouts shade only botanical LOD1 using the conifer branch axis',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:cinematicTrees?'ENLB':'ENML'},cinematicTrees});
  for(const source of materials)for(const botanical of [false,true]){
   Object.assign(source.userData,{botanical,te3Forest:false,bjorliForest:false,naturalFlora:false});
   const {vertexSource:v,fragmentSource:f}=createForestShader(scene,source,x=>x).material.shaderPath;
   const middle=botanical&&source.forestLevel===1;
   assert.equal(v.includes('let arm=select(1.,progress,lateral);'),middle);
   assert.equal(f.includes('let primary=layer>3.25;'),middle);
   if(!middle)continue;
   assert.ok(v.includes('let lateral=kind<2.&&vertexInputs.part>1.5;'));
   assert.ok(v.includes('let bark=select(1.-arm,1.,vertexInputs.part<.5);'));
   assert.ok(v.includes('select(depth,boughDepth,lateral)'));
   assert.ok(v.includes('select(vertexInputs.part,layer,lateral&&!secondary)'));
   assert.equal(v.includes('let twist=.12*arm*'),cinematicTrees);
   assert.equal(v.includes('treeHeight+=h*p.y*(1.-p.y)*arm*'),cinematicTrees);
   assert.ok(f.includes('cutoff=mix(.085,.155,sprayDetail);'));
   assert.ok(f.includes('let relief=texel.gb*2.-1.;'));
   assert.ok(f.includes('incidentBranch*throughBranch'));
  }
 }
});

test('primary tips attenuate less beam than roots at equal needle density',()=>{
 for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
  const depth=i/32, exposedLeader=j/32;
  let previous=0;
  for(let k=0;k<=16;k++){
   const arm=k/16;
   const bough=depth+(1-arm-depth)*.38*(1-exposedLeader);
   const mass=.55*(1.12-.42*arm);
   const incident=2**(-2.14*bough*(.62+.64*mass));
   assert.ok(incident>=previous&&incident<=1);
   previous=incident;
  }
 }
});

test('secondary shoots reuse close needle textures and reject gaps before pigment and stand colour',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials,uniforms}=forestMaterials({location:{icao:cinematicTrees?'ENLB':'ENML'},cinematicTrees});
  const photos=[{name:'fir-detail'},{name:'fir-relief'},{name:'bark'}];
  uniforms.firPhotos={value:photos};
  for(const source of materials)for(const botanical of [false,true]){
   Object.assign(source.userData,{botanical,naturalFlora:false,bjorliForest:false});
   const {material,update}=createForestShader(scene,source,x=>x);
   const {vertexSource:v,fragmentSource:f}=material.shaderPath;
   const enabled=botanical&&source.forestLevel===1;
   assert.equal(f.includes('let shootUV='),enabled);
   assert.equal(v.includes('let joint=select(.58,.62,vertexInputs.part>3.02);'),enabled);
   if(!enabled)continue;
   const bound=new Map();
   material.setTexture=(name,texture)=>{bound.set(name,texture);return material;};
   update();
   assert.equal(bound.get('firMask'),photos[1]);
   assert.equal(bound.get('firPhoto'),photos[0]);
   assert.ok(!bound.has('firBark'));
   assert.ok(v.includes('mix(joint,1.,vertexInputs.uv.y)'));
   assert.ok(v.includes('if(secondary){\n          uv=vertexInputs.uv;'));
   const derivative=f.indexOf(cinematicTrees?'let baseDx=dpdx(uv)':'let sprayDx=dpdx(uv)');
   const fade=f.indexOf('let grain =');
   const mask=f.indexOf('textureSampleLevel(firMask');
   const rejection=f.indexOf('if(mass<cutoff){discard;}');
   const pigment=f.indexOf('textureSampleLevel(firPhoto');
   assert.ok(derivative>=0&&derivative<fade&&fade<mask&&mask<rejection&&rejection<pigment);
   assert.ok(pigment<f.indexOf('let surface=standColour('));
   assert.ok(f.includes('twigMass=saturate(mass*(1.12-.42*uv.y))'));
  }
 }
});
