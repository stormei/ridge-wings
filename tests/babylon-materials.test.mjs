import {createFlightRoot} from '../src/aircraft/flight-part.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';
import {dfg} from '../src/rendering/babylon/fields/dfg.js';
import {createHash} from 'node:crypto';
import {createMeLighting,airframeMask} from '../src/rendering/babylon/as33-lighting.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {part,panel as plane,branch,surface,imageMap,DOUBLESIDE} from './fixtures/render-source.mjs';
import {aircraftLight,shadowLight} from '../src/rendering/babylon/aircraft-light-inputs.js';
import {PixelField} from '../src/rendering/babylon/pixel-field.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {createLiftFlow} from '../src/atmosphere/lift-flow.js';
import {createRiverMaterial,riverGeometry} from '../src/scenery/water/river-water.js';
import {createPropellerVisual} from '../src/aircraft/powered/propeller-visual.js';
import {makeMasterLens} from '../aircraft/as33-me/master-glass.js';
import {inventoryMaterial} from '../src/scenery/vegetation/viewer-terrain.js';
import {createReplayLine} from '../src/ui/replay-line.js';

function setup(t) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const library = createMaterialLibrary(scene);
  t.after(() => { library.dispose(); engine.dispose(); });
  return {scene, engine, library};
}

test('the same albedo texture survives a material swap and follows UV offsets and source disposal', t => {
  const {scene,library} = setup(t);
  const map = imageMap({data:new Uint8Array([20,90,170,255]),width:1,height:1});
  map.gammaSpace = true;
  map.wrapU = Texture.WRAP_ADDRESSMODE;
  map.channel = 1;
  const first = surface({map, roughness:.61, color:0x84bbff});
  const second = surface({unlit:true,map});
  const lit = library.get(first);
  const unlit = library.get(second);
  assert.equal(lit.albedoTexture,unlit.albedoTexture);
  assert.equal(lit.albedoTexture.wrapU,Texture.WRAP_ADDRESSMODE);
  assert.equal(lit.albedoTexture.coordinatesIndex,1);
  // Hardware sRGB decoding disables the equivalent shader conversion.
  const hardware=lit.albedoTexture.getInternalTexture()._useSRGBBuffer;
  assert.equal(Number(!!hardware)+Number(lit.albedoTexture.gammaSpace),1);
  assert.equal(lit.roughness,.61);
  assert.equal(lit.albedoColor.g,first.color.g);
  assert.equal(unlit.unlit,true);
  first.dispose();
  assert.ok(!scene.materials.includes(lit));
  assert.ok(scene.textures.includes(unlit.albedoTexture));
  map.offset.x=.38;
  assert.equal(library.get(second).albedoTexture.uOffset,.38);
  map.dispose();
  assert.ok(!scene.textures.includes(unlit.albedoTexture));
});

test('live cockpit canvases upload once per source revision and preserve the glTF vertical orientation', t => {
  const {engine, library} = setup(t);
  const canvas = {width:64,height:32,getContext(){return {};}};
  const texture = imageMap(canvas);
  texture.flipY = false;
  const screen = surface({unlit:true,map:texture,side:DOUBLESIDE});
  const revisions = [];
  engine.updateDynamicTexture = (_target,image,flip) => {
    assert.equal(image,canvas);
    revisions.push(flip);
  };
  const first = library.get(screen);
  assert.equal(first.backFaceCulling,false);
  assert.equal(library.get(screen),first);
  assert.deepEqual(revisions,[false]);
  texture.needsUpdate=true;
  assert.equal(library.get(screen).albedoTexture,first.albedoTexture);
  assert.deepEqual(revisions,[false,false]);
});

test('Me polish uses a linear tile on the second UV set independent of the base finish',t=>{
  const {library}=setup(t);
  const tile=imageMap({data:new Uint8Array([255,204,255,255]),width:1,height:1});
  tile.channel=1;
  const panel=surface({surface:'coated',clearcoat:.82,clearcoatRoughness:.076,clearcoatRoughnessMap:tile});
  panel.userData.exteriorFinish='panel';
  const material=library.get(panel);
  const film=material.clearCoat;
  assert.equal(film.isEnabled,true);
  assert.equal(film.useRoughnessFromMainTexture,true);
  assert.equal(film.texture.coordinatesIndex,1);
  assert.equal(film.texture.gammaSpace,false);
  assert.equal(material.albedoTexture,null);
  assert.equal(material.metallicTexture,null);
  assert.equal(library.get(panel).clearCoat.texture,film.texture);
});

test('draped roads keep their original transverse UV and view-depth fade',t=>{
  const {scene}=setup(t);
  const source=surface({transparent:true,depthWrite:false});
  source.customProgramCacheKey=()=>'bjorli-road-feather-v1';
  const pbr=new PBRMaterial('road',scene);
  Object.defineProperty(pbr,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installSurfaceEffects(pbr,source,{name:'BJORLI_ROADS'},x=>x);
  const feather=pbr.pluginManager.getPlugin('FlightRoadFeather');
  const attributes=[];
  feather.getAttributes(attributes);
  assert.deepEqual(attributes,['uv']);
  assert.match(feather.getCustomCode('vertex').CUSTOM_VERTEX_UPDATE_WORLDPOS,/vertexInputs.uv.y, -\(scene.view \* worldPos\).z/);
  const alpha=feather.getCustomCode('fragment').CUSTOM_FRAGMENT_UPDATE_ALPHA;
  assert.match(alpha,/alpha \*= roadEdge/);
  assert.match(alpha,/smoothstep\(1800., 4500., road.y\)/);
});

test('solid acrylic trim retains depth and metal highlights next to the transparent vent',t=>{
  const {library}=setup(t);
  const trim=surface({name:'Me | polished acrylic edge',metalness:.24,roughness:.21});
  const target=library.get(trim);
  assert.equal(target.needAlphaBlending(),false);
  assert.equal(target.disableDepthWrite,false);
  assert.equal(target.roughness,.21);
  assert.equal(target.alpha,1);
});

test('the AS 33 Me windshield and optical covers transmit the scene even when the legacy source opacity is one', t => {
  const {library} = setup(t);
  const face = part(plane());
  const lens = makeMasterLens(face,'LX9070',null);
  const canopy = surface({surface:'coated',transmission:1,side:DOUBLESIDE});
  for (const source of [lens,canopy]) {
    const glass = library.get(source,face);
    assert.equal(source.opacity,1);
    assert.ok(glass.alpha > 0 && glass.alpha < .1);
    assert.equal(glass.useLinearAlphaFresnel,true);
    assert.equal(glass.needAlphaBlending(),true);
    assert.equal(glass.disableDepthWrite,true);
  }
});

test('terrain uses alpha testing, reverse-depth offsets and back face culling', t => {
  const {library} = setup(t);
  const source = surface({vertexColors:true, alphaTest:.42, polygonOffset:true,
    polygonOffsetFactor:-1.5, polygonOffsetUnits:-2});
  const tile = library.get(source);
  assert.equal(tile.transparencyMode,Material.MATERIAL_ALPHATEST);
  assert.equal(tile.alphaCutOff,.42);
  assert.equal(tile.disableDepthWrite,false);
  assert.equal(tile.zOffset,-1.5);
  assert.equal(tile.zOffsetUnits,-2);
  assert.equal(tile.cullBackFaces,true);
  assert.equal(tile.backFaceCulling,true);
});

test('flight effects use native WGSL and survive updates from the original simulator controllers', t => {
  const {library,scene} = setup(t);
  const root = branch();
  const {materials, uniforms} = forestMaterials({});
  uniforms.sprayMap.value = new PixelField(new Uint8Array(2),1,1,Constants.TEXTUREFORMAT_RG);
  uniforms.crownMap.value = new PixelField(new Uint8Array(4),1,1,Constants.TEXTUREFORMAT_RGBA);
  for (const source of materials) root.attach(part(plane(),source));
  createLiftFlow(root,{width:700,height:400});
  const river=new GroundPart(riverGeometry({points:[[0,0],[80,20]],width:16},()=>0),createRiverMaterial());
  const propeller = createPropellerVisual([],createFlightRoot(scene),new Vector3(0,0,1));
  propeller.update(700);
  const effects=[...root.children,...root.airfieldParts,river,propeller.mesh];
  assert.equal(effects.length,8);
  for (const child of effects) {
    const target = library.get(child.material,child);
    assert.equal(target.options.shaderLanguage,ShaderLanguage.WGSL);
    assert.equal(target.needAlphaBlending(),child.material.transparent);
    assert.equal(target.disableDepthWrite,!child.material.depthWrite);
    assert.equal(library.get(child.material,child),target);
  }
});

test('the SR16 viewer retains the original classification texture until the terrain is released', t => {
  const {scene, library} = setup(t);
  const geometry = plane(8,8);
  const source = inventoryMaterial(geometry,{
    tiles:[{width:2,height:1,at:x => x+1}],
    gridAt:(x,z) => ({col:1+x/8,row:.5+z/8})
  });
  const material = library.get(source);
  assert.equal(material.options.shaderLanguage,ShaderLanguage.WGSL);
  const [cells] = material.getActiveTextures();
  assert.equal(cells.gammaSpace,false);
  assert.equal(cells.getSize().width,2);
  assert.equal(cells.samplingMode,Texture.NEAREST_SAMPLINGMODE);
  source.dispose();
  assert.ok(!scene.textures.includes(cells));
  assert.ok(!scene.materials.includes(material));
  geometry.dispose();
});

test('the debrief ribbon preserves cumulative dash distances, opacity and both segment endpoints', t => {
  const {library} = setup(t);
  const line = createReplayLine([0,0,0, 3,4,0, 3,4,12],[1,0,0, 0,1,0, 0,0,1],
    {linewidth:4,opacity:.5,dashed:true,dashSize:3,gapSize:9});
  const {uv,position,opposite,color} = line.geometry.attributes;
  assert.deepEqual(Array.from({length:8},(_,i)=>uv.getX(i)),[0,0,5,5,5,5,17,17]);
  assert.equal(line.geometry.index.count,12);
  assert.equal(position.getZ(6),12);
  assert.equal(opposite.getZ(6),0);
  assert.equal(opposite.getZ(4),12);
  assert.equal(color.getY(4),1);
  assert.equal(color.getW(4),.5);
  const material = library.get(line.material,line);
  assert.equal(material.options.shaderLanguage,ShaderLanguage.WGSL);
  assert.equal(material.needAlphaBlending(),true);
  assert.equal(material.disableDepthWrite,true);
  assert.equal(material.backFaceCulling,false);
  line.geometry.dispose();
  line.material.dispose();
});

test('eye adaptation reuses the same shader until exposure returns to neutral', t => {
  const {library} = setup(t);
  const {imageProcessingConfiguration: processing} = library.get(surface());
  let updates = 0;
  processing.onUpdateParameters.add(() => updates++);
  library.processing.exposure = 1.05;
  library.processing.exposure = 1.073;
  assert.equal(processing.exposure, 1.073);
  assert.equal(updates, 1);
  library.processing.exposure = 1;
  assert.equal(updates, 2);
});

test('panel sky and point bounce transfer aircraft coordinates and isolate the airframe', t=>{
  const {scene,library}=setup(t);
  new DirectionalLight('sun',Vector3.Down(),scene);
  const world=new DirectionalLight('world',Vector3.Down(),scene);
  const sky=shadowLight(0xffffff,2.82);
  sky.position.set(10,15,-8);
  sky.target.position.set(10,7,-8);
  const bounce={...aircraftLight(0xffe2c1,.174),distance:3};
  bounce.position.set(6,7,8);
  const rig={sun:shadowLight(0xffffff,1),sky,bounce,ambient:{...aircraftLight(0xffffff,1),groundColor:aircraftLight(0xffffff,1).color},diffuse:aircraftLight(0xffffff,1),
    fill:aircraftLight(0xffffff,1),ground:aircraftLight(0xffffff,1)};
  rig.fill.position.set(3,0,0);
  rig.ground.position.set(0,-2,0);
  const panel=createMeLighting(scene,rig);
  panel.sync();
  assert.equal(world.excludeWithLayerMask,airframeMask);
  assert.deepEqual(scene.getLightByName('Me fill').direction.asArray(),[-1,0,0]);
  assert.deepEqual(scene.getLightByName('Me ground').direction.asArray(),[0,1,0]);
  const key=scene.getLightByName('Me skylight');
  assert.equal(key.includeOnlyWithLayerMask,airframeMask);
  assert.deepEqual(key.position.asArray(),sky.position.asArray());
  assert.deepEqual(key.direction.asArray(),[0,-1,0]);
  assert.deepEqual(scene.getLightByName('Me canopy bounce').position.asArray(),[6,7,8]);
  const cover=part(plane());
  cover.material=makeMasterLens(cover,'ACD57',null);
  scene.mePass={lighting:panel,foreground:new WeakSet([cover]),airframe:new WeakSet()};
  const glass=library.get(cover.material,cover);
  Object.defineProperty(glass,'shaderLanguage',{value:ShaderLanguage.WGSL});
  installSurfaceEffects(glass,cover.material,cover,x=>x);
  assert.equal(glass.maxSimultaneousLights,6);
  assert.equal(glass.disableDepthWrite,true);
  assert.ok(!glass.pluginManager?.getPlugin('MeCapture'));
  panel.dispose();
  assert.equal(world.excludeWithLayerMask,0);
  assert.equal(scene.lights.length,2);
});

test('aircraft GGX lookup matches the reference table and sampling convention',t=>{
  const {engine,library}=setup(t);
  engine.getCaps().textureHalfFloatLinearFiltering=true;
  // Raw RG binary16 coefficients from r185, before binding to Babylon.
  const {data,width,height}=dfg.image;
  assert.ok(data instanceof Uint16Array);
  assert.deepEqual([width,height,data.length],[16,16,512]);
  const encoded=Buffer.alloc(data.byteLength);
  data.forEach((value,i)=>encoded.writeUInt16LE(value,i*2));
  assert.equal(createHash('sha256').update(encoded).digest('hex'),
    'b41ba8e2bd29fa007dfbf034d4d58b853f378062183847846b1f6d228f2c7e79');
  const texture=library.texture(dfg);
  assert.equal(texture,library.texture(dfg));
  assert.equal(texture.textureFormat,Constants.TEXTUREFORMAT_RG);
  assert.equal(texture.textureType,Constants.TEXTURETYPE_HALF_FLOAT);
  assert.equal(texture.invertY,false);
  assert.equal(texture.noMipmap,true);
  assert.equal(texture.samplingMode,Texture.BILINEAR_SAMPLINGMODE);
  assert.equal(texture.wrapU,Texture.CLAMP_ADDRESSMODE);
  assert.equal(texture.wrapV,Texture.CLAMP_ADDRESSMODE);
  assert.equal(texture.gammaSpace,false);
});

test('Bjorli tiles with different sampler sets never reuse the same terrain shader', t=>{
  const {scene}=setup(t);
  const texture=imageMap({data:new Uint8Array([128,255,128,255]),width:1,height:1});
  const groundTextures={ready:{value:true}};
  for(const name of ['mask','color','grass','gravel','normal','arm'])groundTextures[name]={value:texture};
  const tile=withElevation=>{
    const source=surface();
    source.userData={
      clipMin:new Vector2(1,1),clipMax:new Vector2(-1,-1),
      forestRelief:{map:texture,sun:new Vector3(0,1,0)},
      groundTextures
    };
    if(withElevation)source.userData.elevationNormals={texture,bounds:{minX:-1,minZ:-1,maxX:1,maxZ:1}};
    const pbr=new PBRMaterial('ground',scene);
    Object.defineProperty(pbr,'shaderLanguage',{value:ShaderLanguage.WGSL});
    installSurfaceEffects(pbr,source,null,x=>x);
    return pbr;
  };
  const far=tile(false),near=tile(true);
  const flat=far.pluginManager.getPlugin('FlightTerrainGround');
  const slope=near.pluginManager.getPlugin('FlightTerrainGroundSlope');
  assert.notEqual(flat.getClassName(),slope.getClassName());
  const a=[],b=[];
  flat.getSamplers(a);
  slope.getSamplers(b);
  assert.ok(!a.includes('fieldSlope'));
  assert.deepEqual(b,[...a,'fieldSlope']);
  assert.ok(a.includes('field_mask'));
  assert.match(flat.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_FOG,/opticalDepth/);
});

test('building AO reaches hemispheric lighting only for opted-in materials', t => {
  const {library} = setup(t);
  const aoMap = imageMap({data:new Uint8Array([96,96,96,255]),width:1,height:1});
  aoMap.channel = 1;
  const wall = surface({aoMap});
  wall.userData.analyticalLightAO = .88;
  const lit = library.get(wall);
  assert.equal(lit.ambientTexture.coordinatesIndex,1);
  assert.equal(lit.ambientTextureImpactOnAnalyticalLights,.88);
  assert.equal(library.get(surface({aoMap})).ambientTextureImpactOnAnalyticalLights,0);
});
