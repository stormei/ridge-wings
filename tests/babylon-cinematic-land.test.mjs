import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as sample from './fixtures/render-source.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';

const previous=globalThis.location;
try{
 globalThis.location={search:'?atmosphere=cinematic'};
 await import('../src/rendering/babylon/atmosphere-profile.js');
}finally{
 if(previous===undefined)delete globalThis.location;
 else globalThis.location=previous;
}
const {createFlightShader,installSurfaceEffects}=await import('../src/rendering/babylon/flight-shaders.js');
const {createBabylonSky}=await import('../src/rendering/babylon/sky.js');
const {canopyWGSL}=await import('../src/rendering/babylon/bjorli-ground.js');
const {waterFragment}=await import('../src/rendering/babylon/water.js');

test('lake reflections use the terrain, shadow cascades and shared aerial perspective only on valley water',()=>{
 const lake=waterFragment(true),other=waterFragment(false);
 assert.match(lake,/lakeSkyVisibility\(point,reflected\)/);
 assert.match(lake,/groundCloudTransmission\(point,uniforms.eye\)\*ridgeTransmission\(point\).x/);
 assert.match(lake,/sceneryAir\(combined/);
 assert.doesNotMatch(other,/ridgeAtlas|cloudAtlas|sceneryAir|lakeSkyVisibility/);
 assert.match(other,/exp\(-fog\*fog\)/);
});

test('cinematic terrain differentiates procedural bands without extra samplers or displacement',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const tile=new PBRMaterial('ground',scene);
 Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const source=sample.surface({userData:{clipMin:{},groundTextures:{},forestRelief:{}}});
 installSurfaceEffects(tile,source,null,x=>x);
 const ground=tile.pluginManager.getPlugin('FlightTerrainGround');
 const names=[];
 ground.getSamplers(names);
 assert.deepEqual(names,['crownRelief','field_mask','field_color','field_grass','field_gravel','field_normal','field_arm']);
 assert.equal(ground.getCustomCode('vertex').CUSTOM_VERTEX_UPDATE_POSITION,undefined);
 const shading=ground.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.match(shading,/dpdx\(mountainHeight\)/);
 assert.match(shading,/dpdy\(mountainHeight\)/);
 assert.ok(shading.includes('sqrt(bands*bands+vec2f(.0064))'));
 assert.ok(shading.includes('landGradient*reliefAmount*regional*(1.-.94*rockyArea)'));
 assert.doesNotMatch(shading,/dpd[xy]\(surfaceAlbedo/);
 assert.match(shading,/naturalSurface=allow\*\(1\.-verge\)/);
 assert.match(shading,/projectedSlope/);
 assert.match(shading,/textureSampleGrad\(field_gravel,field_gravelSampler,cragUV,cragDx,cragDy\)/);
 assert.match(shading,/textureSampleLevel\(albedoSampler,albedoSamplerSampler,detailUV,coarseLevel\)/);
 assert.ok(shading.indexOf('let photoArea=')<shading.indexOf('if(footprint<17.'));
 assert.ok(shading.indexOf('if(footprint<17.')<shading.indexOf('let surrounding='));
 assert.match(shading,/photoResidual\*detailAmount\*\(1\.-recovery\)\*photoWeight\*interior\*naturalSurface/);
 assert.match(shading,/let clearing=\(1\.-land.a\)\+marsh\*smoothstep\(425\.,458\.,-localStrip.y\)/);
 assert.match(shading,/let apron=smoothstep\(-\.5,4\.,apronMargin\+coarse\*1\.8\)/);
 assert.match(shading,/let allow=\(1\.-land\.a\)\*apron/);
 assert.match(shading,/shadow=darkness\/\(\.28\+darkness\)/);
 assert.match(shading,/recovery=corridor\*max\(.+shadow,.+seam/);
 assert.match(shading,/paint=mix\(mix\(gravel,soil,pasture\),cut,smoothstep/);
 assert.match(shading,/meadowWeight.*scan\*\(1\.-verge\)/);
 assert.equal(shading.split('textureSample(crownRelief,').length,2);
 assert.ok(ground.getCustomCode('fragment').CUSTOM_FRAGMENT_DEFINITIONS.includes(canopyWGSL));
 assert.match(shading,/forestPatch\(ground\)/);
 assert.match(shading,/standTint\(standTone\)-floorShade/);
 assert.doesNotMatch(canopyWGSL,/texture|sampler|cameraPosition|uniforms/);
});

test('Cinematic alpine materials share the elevation sample and use neutral shelter beyond the last slope ring',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const near of [false,true]){
  const tile=new PBRMaterial('ground',scene);
  Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
  const userData={clipMin:{},groundTextures:{},forestRelief:{}};
  if(near)userData.elevationNormals={texture:{}};
  installSurfaceEffects(tile,sample.surface({userData}),null,x=>x);
  const plugin=tile.pluginManager.getPlugin('FlightTerrainGround'+(near?'Slope':''));
  const code=plugin.getCustomCode('fragment');
  const surface=code.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
  assert.equal(surface.split('textureSample(fieldSlope,').length-1,Number(near));
  assert.match(surface,near?/let slopeShelter=.*elevSample\.a.*blendSlope/:/let slopeShelter=0\.;/);
  assert.match(surface,/crag\*planes\.y\+east\*planes\.x\+south\*planes\.z/);
  assert.match(surface,/let drainage=max\(0\.,slopeShelter\)/);
  assert.match(surface,/let bedding=dot\(ground,/);
  assert.match(surface,/wetSoil=clamp\(marsh\*corridor/);
  assert.match(surface,/let alpineRoughness=.*bedrock.*scree.*moor.*snow/);
  const hook=Object.values(code).find(s=>s.includes('var roughness:'));
  assert.match(hook,/roughness=mix\(roughness,alpineRoughness,alpineCoverage\);/);
  assert.ok(hook.indexOf('alpineRoughness')<hook.indexOf('microSurface='));
 }
});

test('roof sky reflection is confined to tagged surfaces without an environment map',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const [userData,name,metalness=0] of [[{roofSurface:true},'RoofDaylight'],[{roofSurface:true},'FoldedRoofLight',.25],
  [{norwegian:true},'NorwegianRoofLight'],
  [{urban:true},'UrbanRoofLight'],[{mappedWalls:true},null],[{bjorliGlass:true},null]]){
  const material=new PBRMaterial('building',scene);
  Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installSurfaceEffects(material,sample.surface({userData,metalness}),null,x=>x);
  const plugin=material.pluginManager.getPlugin(name??'RoofDaylight');
  if(!name){assert.ok(!plugin);continue;}
  const code=Object.values(plugin.getCustomCode('fragment')).join('');
  assert.match(code,/defined\(HEMILIGHT1\) && !defined\(REFLECTION\)/);
  assert.match(code,/numLights==2\.[\s\S]*geometricNormalW.y[\s\S]*aoOut.ambientOcclusionColor/);
  assert.match(code,/specularBase\+=returnLight\*fresnel/);
  assert.match(code,/reflect\(-viewDirectionW,normalW\)/);
  assert.doesNotMatch(code,/cascadeTransmission|shadowFar/);
  assert.equal(code.includes('let unresolved='),name==='FoldedRoofLight');
  assert.equal(code.includes('fragmentInputs.rwCover'),!userData.roofSurface);
  assert.equal(code.includes('fragmentInputs.rwEave'),!!userData.norwegian);
 }
});

test('all visible forest LODs share ridge shadows and the changing sky, excluding projected decals',async t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const assets=await loadTakramAssets(async url=>{
  const b=await readFile(url);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 });
 const sky=createBabylonSky(scene,assets,{localBudget:true});
 const {materials}=forestMaterials({});
 const shaped=forestMaterials({cinematicTrees:true}).materials;
 const sunDirection={x:0,y:.8,z:.6};
 const weather=cover=>sky.update({sunDirection,elevation:583,altitude:914,weather:{cover}});
 const shaders=materials.map(source=>createFlightShader(scene,source,null,x=>x));
 const power=shaders.map(({material})=>{
  const values=[];
  const set=material.setVector2.bind(material);
  material.setVector2=(name,v)=>{
   if(name==='forestDaylight')values.push(v.asArray());
   return set(name,v);
  };
  return values;
 });
 for(const cover of [.38,.98]){
  weather(cover);
  for(const shader of shaders)shader.update();
 }
 for(const [i,{material}] of shaders.entries()){
  const visible=i!==4;
  // The same Cinematic sky can serve ordinary four-corner tree pages.
  // Only the matching five-vertex local projection should bend in depth.
  const detail=createFlightShader(scene,shaped[i],null,x=>x).material.shaderPath;
  const billboard=i===2||i===3;
  for(const source of [detail,material.shaderPath]){
   assert.equal(source.fragmentSource.includes('gap*uniforms.forestDaylight.y*wrap*daylight'),visible);
   assert.equal(source.fragmentSource.includes('let gap=mix(.39,.09,closure)'),visible);
   assert.equal(source.fragmentSource.includes('let needle=kind<2'),visible);
   assert.equal(source.fragmentSource.includes('rgb=cloudShadeColour(rgb,terrainLight.x-localBeam)'),visible);
   assert.equal(source.fragmentSource.includes('skyFill*(1.-needleShare)'),visible);
   assert.equal(source.fragmentSource.includes('rgb+=needleLight'),visible);
   assert.equal(source.vertexSource.includes('uniform sceneryJitter:'),billboard);
   assert.equal(source.vertexSource.includes('stableCrown=smoothstep(2200.,3000.,d)'),billboard);
   assert.equal(source.vertexSource.includes('uniforms.sceneryJitter*(vertexOutputs.position.w*stableCrown)'),billboard);
  }
  assert.equal(material.options.uniforms.includes('sceneryJitter'),billboard);
  assert.doesNotMatch(material.shaderPath.vertexSource,/let shapeWeight=/);
  assert.equal(detail.vertexSource.includes('let shapeWeight='),i===2);
  assert.equal(detail.vertexSource.includes('let whorl='),i===1);
  assert.equal(detail.fragmentSource.includes('crownDepthSampler'),i===2);
  if(i===2||i===3){
   const code=detail.fragmentSource,fade=code.indexOf('if (input.shade.z<');
   assert.ok(code.indexOf('let dy=dpdy(uv)')<fade&&fade<code.indexOf('var tree=textureSampleLevel'));
   if(i===2)assert.ok(fade>=0&&fade<code.indexOf('front=textureSampleLevel'));
  }
  assert.equal(detail.fragmentSource.includes('let shortRange='),i===4);
  assert.equal(detail.fragmentSource.includes('let transmitted=back'),i===0);
  assert.doesNotMatch(material.shaderPath.fragmentSource,/crownDepthSampler/);
  assert.equal(detail.vertexSource.includes('uv=(p.xz+'),i===1);
  assert.equal(detail.fragmentSource.includes('let fissure='),i<2);
  assert.equal(detail.fragmentSource.includes('let spray ='),i===0);
  assert.equal(detail.fragmentSource.includes('let clump='),i===1);
  assert.equal(detail.fragmentSource.includes('let stride=vec2f(1./24.,1./12.)'),i===2||i===3);
  assert.equal(detail.fragmentSource.includes('let sideUV=coord+vec2f(.5,0.)'),i===2||i===3);
  assert.equal(detail.fragmentSource.includes('tree=mix(tree,side,sideWeight)'),i===2||i===3);
  assert.equal(detail.fragmentSource.includes('tree.a<0.45'),i===2||i===3);
  const code=material.shaderPath.fragmentSource;
  // The fragment shaders use the same world-space field at each tree's
  // base. Only the two billboard levels need the crown normal envelope.
  assert.equal(code.includes(canopyWGSL),visible);
  assert.equal(code.includes('forestPatch(input.stand.xy)'),visible);
  assert.equal(code.includes('standTint(standTone)'),visible);
  assert.equal(code.includes('let envelope='),i===2||i===3);
  if(i===2||i===3){
   assert.equal(code.split('textureSampleLevel(trees,').length-1,2);
   assert.ok(code.indexOf('let envelope=')<code.indexOf('normalXY.x=-normalXY.x'));
  }
  assert.equal(code.includes('ridgeTransmission(input.treePosition)'),visible);
  assert.equal(code.includes('uniforms.forestDaylight'),visible);
  assert.equal(material.getActiveTextures().some(texture=>texture?.name==='Bjorli ridge sunlight'),visible);
  if(visible){
   const [clear,cloudy]=power[i];
   assert.ok(clear[0]>cloudy[0]&&clear[1]>cloudy[1]);
   assert.ok(cloudy[1]>cloudy[0]*8);
   assert.deepEqual(power[i],power[0]);
  }else assert.equal(power[i].length,0);
 }
 sky.dispose();
});
