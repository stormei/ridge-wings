import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {createRidgeLight,projectRidges,terrainShelter} from '../src/rendering/babylon/ridge-light.js';

function field(segments=8){
 return {name:'far',segments,baseHeights:new Float32Array((segments+1)**2),
  bounds:{minX:-400,minZ:-200,maxX:400,maxZ:200}};
}
function height(pixels,x,z){
 const i=4*(z*512+x);
 return ((pixels[i]<<8)+pixels[i+1])/4-8192;
}

test('terrain atlas preserves height and valley shelter across sun changes',()=>{
 const grid=field(20),pixels=new Uint8Array(512*1024*4);
 for(let z=0;z<=20;z++)for(let x=0;x<=20;x++)grid.baseHeights[z*21+x]=x*7-z*3-112;
 terrainShelter(grid,pixels,512);
 const i=4*((512+10)*512+10);
 assert.equal(pixels[i+2]*12-648,-72);
 assert.equal(pixels[i+3],0,'inclined planes do not occlude themselves');
 grid.baseHeights[10*21+10]-=32;
 terrainShelter(grid,pixels,512);
 assert.ok(pixels[i+3]>0,'hollow has reduced sky access');
 const ground=pixels.slice(i+2,i+4);
 projectRidges(grid,{x:1,y:.4,z:.6},pixels,512);
 assert.deepEqual(pixels.slice(i+2,i+4),ground);
 assert.equal(pixels[4*(10*512+10)+3],0,'other grid remains independent');
});

test('the light-facing slope stays lit while a ridge shadows the opposite valley',()=>{
 const lod=field(),pixels=new Uint8Array(512*512*8);
 lod.baseHeights[4*9+4]=100;
 const original=lod.baseHeights.slice();
 for(const sign of [-1,1]){
  projectRidges(lod,{x:sign,y:.25,z:0},pixels);
  assert.equal(height(pixels,4,4),-25);
  assert.equal(height(pixels,4-sign,4),75);
  assert.equal(height(pixels,4-sign*3,4),25);
  assert.equal(height(pixels,4+sign,4),-25);
  // South uses half the east grid spacing.
  projectRidges(lod,{x:0,y:.25,z:sign},pixels,512);
  assert.equal(height(pixels,4,512+4-sign),87.5);
  assert.equal(height(pixels,4,512+4+sign),-12.5);
  assert.equal(height(pixels,4-sign,4),75);
 }
 assert.deepEqual(lod.baseHeights,original);
});

test('oblique sun follows physical grid spacing and preserves height differences',()=>{
 const lod=field(),pixels=new Uint8Array(512*512*4);
 lod.baseHeights.fill(-200);
 lod.baseHeights[4*9+4]=300;
 projectRidges(lod,{x:1,y:.5,z:-.5},pixels);
 assert.equal(height(pixels,1,7),150);
 assert.equal(height(pixels,1,6),-250);
 projectRidges(lod,{x:1,y:.5,z:-.25},pixels);
 assert.equal(height(pixels,3,4),0);
 assert.equal(height(pixels,3,5),0);
 assert.equal(height(pixels,3,6),-250);
 assert.equal(projectRidges(lod,{x:0,y:1,z:0},pixels),false);
 assert.equal(projectRidges(lod,{x:.5,y:-.2,z:.4},pixels),false);
});

test('a diagonal ray cannot repeat an edge peak along the map boundary',()=>{
 const lod=field(),pixels=new Uint8Array(512*512*4);
 lod.baseHeights[7*9+8]=400;
 projectRidges(lod,{x:1,y:.1,z:.5},pixels);
 assert.equal(height(pixels,7,6),390);
 assert.equal(height(pixels,6,5),380);
 assert.equal(height(pixels,7,5),-10);
 // A parallel ray stays on the boundary.
 projectRidges(lod,{x:0,y:.1,z:.5},pixels);
 assert.equal(height(pixels,8,5),380);
});

test('only changed sun or published outer and far heights require an atlas upload',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 const ridge=createRidgeLight(scene),sun={x:1,y:.25,z:0};
 let uploads=0;
 const [atlas]=scene.textures;
 atlas.update=()=>{uploads++;};
 ridge.setTerrain({...field(),name:'near'});
 ridge.update(sun);
 assert.equal(uploads,0);
 ridge.setTerrain(field());
 ridge.update(sun);
 ridge.update({...sun});
 assert.equal(uploads,1);
 ridge.setTerrain({...field(4),name:'outer'});
 ridge.update(sun);
 assert.equal(uploads,2);
 const values={};
 ridge.bind({setTexture:(name,t)=>assert.equal(t,atlas),setVector4:(name,v)=>{values[name]=v;}});
 assert.deepEqual(values.ridgeSteps.asArray().slice(0,2),[8,4]);
 assert.deepEqual(values.ridgeFarGrid.asArray(),[-400,-200,1/800,1/400]);
 sun.z=-.7;
 ridge.update(sun);
 assert.equal(uploads,3);
 ridge.update({x:0,y:-1,z:0});
 assert.deepEqual(values.ridgeSteps.asArray().slice(0,2),[0,0]);
 assert.equal(uploads,3);
 ridge.dispose();
 assert.equal(scene.textures.length,0);
});

test('Cinematic Bjorli receivers sample the ridge field once per vertex for sunlight and shelter',async t=>{
 const old=globalThis.location;
 let sky;
 try{
  globalThis.location={search:'?atmosphere=cinematic'};
  sky=await import('../src/rendering/babylon/sky.js');
 }finally{
  if(old===undefined)delete globalThis.location;
  else globalThis.location=old;
 }
 const {loadTakramAssets}=await import('../src/rendering/babylon/takram.js');
 const assets=await loadTakramAssets(async url=>{
  const data=await readFile(url);
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
 });
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 for(const localBudget of [false,true]){
  const env=sky.createBabylonSky(scene,assets,{localBudget});
  const material=new PBRMaterial('terrain',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  sky.installCloudShadows(material);
  const plugin=material.pluginManager.getPlugin('FlightCloudShadows');
  const vertex=plugin.getCustomCode('vertex'),fragment=plugin.getCustomCode('fragment');
  const names=[];
  plugin.getSamplers(names);
  assert.equal(names.includes('ridgeAtlas'),localBudget);
  assert.equal(vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS.includes('ridgeTransmission(worldPos.xyz)'),localBudget);
  assert.equal(fragment.CUSTOM_FRAGMENT_DEFINITIONS.includes('ridgeAtlas'),false);
  const beam=Object.values(fragment).find(v=>v.includes('if(numLights==0.)'));
  assert.equal(beam.includes('let ridgeBeam=fragmentInputs.ridgeLight.x;'),localBudget);
  assert.match(beam,/let localBeam=[^;]*ridgeBeam[^;]*;[\s\S]*shadow\*=localBeam;/);
  assert.ok(!names.includes('horizonAtlas9'),'non-terrain receivers retain their original bindings');
  const ground=new PBRMaterial('ground',scene);
  Object.defineProperty(ground,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const state=sky.skyForScene(scene);
  const backup=state.horizon9;
  // NullEngine has no worker. Exercise the live binding layout independently.
  state.horizon9={};
  sky.installCloudShadows(ground,true);
  const terrain=ground.pluginManager.getPlugin('FlightCloudShadows');
  const textures=[];
  terrain.getSamplers(textures);
  assert.ok(textures.includes('horizonAtlas9'));
  assert.match(terrain.getCustomCode('vertex').CUSTOM_VERTEX_UPDATE_WORLDPOS,/landscapeVisibility9/);
  const lit=terrain.getCustomCode('fragment');
  assert.doesNotMatch(lit.CUSTOM_FRAGMENT_DEFINITIONS,/horizonAtlas9/);
  const sun=Object.values(lit).find(v=>v.includes('if(numLights==0.)'));
  assert.ok(sun.includes(localBudget?'ridgeBeam=min(fragmentInputs.ridgeLight.x,horizon9.x)':'ridgeBeam=horizon9.x'));
  assert.match(sun,/open9=saturate\(min\(horizon9.y,plane9\*ridgeSky9\)\)/);
  state.horizon9=backup;
  ground.dispose();
  if(localBudget){
   env.update({sunDirection:{x:0,y:.8,z:.6}});
   env.ridge.setTerrain(field());
   env.prepareFrame();
   const bindings={};
   plugin.bindForSubMesh({updateFloat4:(k,...v)=>{bindings[k]=v;},setTexture:(k,v)=>{bindings[k]=v;}});
   assert.deepEqual(bindings.ridgeSteps.slice(0,2),[8,0]);
   assert.equal(bindings.ridgeAtlas.name,'Bjorli ridge sunlight');
  }
  material.dispose();
  env.dispose();
 }
});

test('stitched focus shadows fit beside valley data and unbind after retirement',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 const ridge=createRidgeLight(scene),sun={x:1,y:.25,z:0};
 const values={};
 let pixels;
 scene.textures[0].update=data=>{pixels=data;};
 ridge.bind({setTexture(){},setVector4:(k,v)=>{values[k]=v;}});
 ridge.setTerrain({...field(320),name:'outer'});
 ridge.update(sun);
 const previous=pixels.slice();
 for(let i=0;i<4;i++){
  const lod=field(i===0?128:64);
  const positions=new Float32Array(lod.baseHeights.length*3);
  positions[(4*(lod.segments+1)+6)*3+1]=180;
  ridge.setFocus({...lod,mesh:{geometry:{attributes:{position:{array:positions}}}}},i);
 }
 ridge.update(sun);
 assert.deepEqual(values.ridgePatchSteps.asArray(),[128,64,64,64]);
 for(const z of [512,644,770,896])assert.ok(height(pixels,357,z+4)>170);
 for(let z=512;z<=832;z++)assert.deepEqual(pixels.subarray(z*2048,z*2048+1284),previous.subarray(z*2048,z*2048+1284));
 for(let i=0;i<4;i++)ridge.setFocus(null,i);
 ridge.update(sun);
 assert.deepEqual(values.ridgePatchSteps.asArray(),[0,0,0,0]);
 ridge.dispose();
});
