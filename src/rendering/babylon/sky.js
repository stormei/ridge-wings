import {terrain9} from './m9-terrain.js';
import {m9LightingWGSL} from './m9-lighting.js';
import {createLandscapeHorizon,horizon9Uniforms,horizon9Vertex,horizon9Varying} from '../../scenery/terrain/m9-horizon.js';
import {createMoistVolume,moistSize,moistSlices} from '../clouds/moist-volume.js';
import {cloudShellOffset,createThermalWeatherMap} from '../clouds/thermal-weather-map.js';
import {createConvectiveVolume,convectionSlices} from '../clouds/convective-volume.js';
import {createPlumeTransition} from '../clouds/plume-guide.js';
import {cumulusBrick,deferredBrick,slices} from '../clouds/cumulus-volume.js';
import {thermalWeather,cloudVolumes,variedBanks,thermalCrowns,parcelClouds,cloudRelief,cloudFine,cloudDepthLight} from './soaring-daylight.js';
import {frontSize} from '../../atmosphere/weather-grid.js';
import {packWeatherFronts} from '../clouds/weather-fronts.js';
import {sceneryShadowWGSL} from './scenery-shadows.js';
import {createRidgeLight,ridgeFunctions,ridgeUniforms} from './ridge-light.js';
import {createCloudPass} from './cloud-resolve.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {RawTexture3D} from '@babylonjs/core/Materials/Textures/rawTexture3D.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {nativeCumulusCoverage} from '../clouds/cloud-coverage.js';
import {cloudDaylight,horizonColour,skyPalette} from '../clouds/sky-colour.js';
import {createThermalCloudField} from '../clouds/thermal-cloud-field.js';

import {createSkyProbe, createCloudProfile, loadTakramAssets, smoothActivity} from './takram.js';
import {atmosphereTier,norwegianDaylight,cloudBands,cloudGroups,dynamicSun} from './atmosphere-profile.js';
import {withCloudGroups} from './cloud-groups.js';
import {slopeContrast} from './daylight-balance.js';
import {createDirectionalSky} from './sky-irradiance.js';
import {atmosphereWGSL,solarAtmosphereWGSL,horizonTintWGSL} from './atmosphere-wgsl.js';
import {shadowMarchWGSL,groundTransmissionWGSL,cloudShadeWGSL} from './cloud-shadow.js';
import {cloudMarchSources,cloudFieldWGSL,cloudMarchWGSL,reflectedMarchWGSL,mediaWGSL} from './clouds-wgsl.js';

// Load all data before the first render, so a failed asset gives the same
// explicit startup error as a failed adapter.
export async function loadBabylonSky(scene,options){
 return createBabylonSky(scene,await loadTakramAssets(),options);
}

// Remove translation in the vertex stage. The ray stays precise at distant
// airfields and the sun has no parallax. WebGPU reverse depth clears to zero.
const vertexSource=`
attribute position: vec3f;
uniform view: mat4x4f;
uniform projection: mat4x4f;
varying ray: vec3f;
@vertex
fn main(input: VertexInputs) -> FragmentInputs {
 vertexOutputs.ray=vertexInputs.position;
 let eye=uniforms.view*vec4f(vertexInputs.position,0.0);
 let clip=uniforms.projection*vec4f(eye.xyz,1.0);
 vertexOutputs.position=vec4f(clip.xy,0.0,clip.w);
}
`;

const common=`
varying ray: vec3f;
uniform cameraPosition: vec3f;
uniform sun: vec3f;
uniform horizon: vec3f;
uniform light: vec4f;
uniform wind: vec4f;
${horizonTintWGSL}
fn horizonColor(dir: vec3f) -> vec3f {
 return horizonTint(dir,uniforms.light.z);
}
`;

const atmosphere=common+atmosphereWGSL;
const cumulus=common+cloudFieldWGSL+cloudMarchWGSL;

// Primary minimum and maximum step (m), perspective growth, solar ray budget (m).
const raySteps={low:[100,1040,1.013,100],medium:[50,450,1.010,180],
 high:[50,320,1.005,180],cinematic:[35,320,1.004,100]};
const skyFields=new WeakMap();
export function smoothSunWeight(up){
 const t=Math.min(1,Math.max(0,(up-.02)/.19));
 return t*t*(3-2*t);
}

// The same resolved Beer shadow atlas lights the ground and the volume.
class CloudShadows extends MaterialPluginBase {
 constructor(material,state,terrain){
  super(material,'FlightCloudShadows',220,{},true,true);
  this.state=state;
  this.terrain=terrain;
  this.scenery=material.getScene().sceneryShadows;
 }
 getClassName(){return 'FlightCloudShadows';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getUniforms(){
  return {ubo:[
   ...(this.terrain&&this.state.horizon9?horizon9Uniforms:[]),
   ...(this.state.ridge?ridgeUniforms.map(name=>({name,size:4,type:'vec4'})):[]),
   ...(this.scenery?[{name:'sceneryEye',size:4,type:'vec4'},...['sceneryNear','sceneryFar'].map(name=>({name,size:16,type:'mat4'}))]:[]),
   ...['shadowNear','shadowFar'].map(name=>({name,size:16,type:'mat4'})),
   ...['groundEye','shadowParams','cloudSolar','diffuseDome'].map(name=>({name,size:4,type:'vec4'}))
  ]};
 }
 getSamplers(samplers){
  samplers.push('cloudAtlas');
  if(this.terrain&&this.state.horizon9)samplers.push('horizonAtlas9');
  if(this.state.ridge)samplers.push('ridgeAtlas');
  if(this.scenery)samplers.push('sceneryNearDepth','sceneryFarDepth');
 }
 bindForSubMesh(buffer,scene,engine,subMesh){
  if(this.terrain)this.state.horizon9?.bind(buffer);
  this.state.ridge?.bindUniforms(buffer);
  if(this.scenery){
   const {near,far,eye,power}=this.scenery;
   buffer.updateFloat4('sceneryEye',eye.x,eye.y,eye.z,power);
   buffer.updateMatrix('sceneryNear',near.projection);
   buffer.updateMatrix('sceneryFar',far.projection);
   subMesh.effect.setDepthStencilTexture('sceneryNearDepth',near.target);
   subMesh.effect.setDepthStencilTexture('sceneryFarDepth',far.target);
  }
  const {solar,matrices,groundEye,params,atlas}=this.state;
  const dome=this.state.roofSky;
  buffer.updateFloat4('diffuseDome',dome.x,dome.y,dome.z,dome.w);
  buffer.updateFloat4('cloudSolar',solar.x,solar.y,solar.z,solar.w);
  if(!atlas)return;
  buffer.updateMatrix('shadowNear',matrices[0]);
  buffer.updateMatrix('shadowFar',matrices[1]);
  buffer.updateFloat4('groundEye',groundEye.x,groundEye.y,groundEye.z,groundEye.w);
  buffer.updateFloat4('shadowParams',params.x,params.y,params.z,params.w);
  buffer.setTexture('cloudAtlas',atlas);
 }
 getCustomCode(stage){
  // Sample at the mesh vertices. The near terrain already uses the full
  // WebGPU minimum of 16 fragment textures with its parent blend active.
  const ridge=this.state?.ridge;
  const h9=this.terrain&&this.state?.horizon9;
  const varying=(ridge?'varying ridgeLight:vec2f;':'')+(h9?horizon9Varying:'');
  if(stage==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:varying+'\n'+(ridge?ridgeFunctions(dynamicSun):'')+(h9?horizon9Vertex:''),
   CUSTOM_VERTEX_UPDATE_WORLDPOS:(ridge?'vertexOutputs.ridgeLight=ridgeTransmission(worldPos.xyz);':'')+
    (h9?'vertexOutputs.horizon9=landscapeVisibility9(worldPos.xyz,uniforms.cloudSolar.xyz);':'')
  };
  if(stage!=='fragment')return null;
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:varying+'\n'+groundTransmissionWGSL+cloudShadeWGSL+(this.scenery?sceneryShadowWGSL:''),
   CUSTOM_FRAGMENT_MAIN_BEGIN:'var skyResponse=vec3f(1.); var cloudBlocked=0.;',
   CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
    #ifndef UNLIT
     finalDiffuse=cloudShadeColour(finalDiffuse,cloudBlocked);
    #endif`,
   '!aggShadow\\+=shadow;numLights\\+=1.0;':`
    if(numLights==0.){
     ${this.terrain?`let horizon9=${h9?'fragmentInputs.horizon9':'vec2f(1.)'};`:''}
     let ridgeBeam=${h9?(ridge?'min(fragmentInputs.ridgeLight.x,horizon9.x)':'horizon9.x'):ridge?'fragmentInputs.ridgeLight.x':'1.'};
     let localBeam=${dynamicSun&&ridge?'mountainBeam(fragmentInputs.vPositionW,scene.vEyePosition.xyz,ridgeBeam)':
       'ridgeBeam*groundCloudTransmission(fragmentInputs.vPositionW,scene.vEyePosition.xyz)'};
     cloudBlocked=ridgeBeam-localBeam;
     shadow*=localBeam;
     ${this.scenery?`
     let localVisibility=sceneryTransmission(fragmentInputs.vPositionW,geometricNormalW);
     shadow*=localVisibility;
     `:''}
     // The hemisphere already blends average sky and soil. Restore the
     // first angular moment of the sky without changing horizontal flux.
     // For a cosine lobe the mean ray along the normal is 2/3.
     let dome=uniforms.diffuseDome;
     let daylight=smoothstep(.015,.28,uniforms.cloudSolar.y);
     let opening=.5+.5*clamp(normalW.y,-1.,1.);
     let sunward=dot(normalW.xz,dome.xz)*(1.-saturate(cloudBlocked));
     let gradient=clamp((sunward+dome.y*(normalW.y-1.))*.666667,-.48,.44);
     let skyLobe=opening*gradient;
     let shade=1.-saturate(shadow);
     let groundView=1.-opening;
     // Local secondary return is driven by the light on the surroundings.
     // Leave broad cloud shade cooler than a sunlit courtyard.
     let returnFlux=groundView*(.16+.36*shade)*(.38+.62*localBeam);
     let skyScatter=shade*opening*(.12+.11*dome.w);
     skyResponse+=daylight*(vec3f(skyLobe)+vec3f(.78,.97,1.27)*skyScatter+
       vec3f(1.16,1.02,.69)*returnFlux);
     ${this.terrain?`
     // Merge overlapping shadow sources by visibility rather than
     // multiplying two estimates of the same missing sunlight.
     shadow=min(shadow,localBeam*(1.-groundCanopy.y));
     ${terrain9.lighting?`let ridgeSky9=${ridge?'fragmentInputs.ridgeLight.y':'1.'};
     ${m9LightingWGSL}`:''}
     let foliage=groundCanopy.x*daylight;
     let filteredSky=vec3f(.57,.66,.61);
     let leafReturn=vec3f(.105,.145,.052)*localBeam;
     skyResponse=mix(skyResponse,skyResponse*filteredSky+leafReturn,foliage);
     skyResponse*=1.+shadeDetail*(1.-shadow);`:''}
    }else if(numLights==1.){
     info.diffuse*=skyResponse;
    }
    aggShadow+=shadow;numLights+=1.0;`
  };
 }
}
export function installCloudShadows(material,terrain=false){
 const state=skyFields.get(material.getScene());
 if(state&&material.shaderLanguage===ShaderLanguage.WGSL)new CloudShadows(material,state,terrain);
}

// Takram already integrates clear-air transmission and the fraction of
// the solar disc visible over the spherical horizon. Apply only the
// additional haze from the visibility control, assuming a 1.2 km layer.
// Use a finite tangent path for grazing angles. Keep direct untouched
// because the same mutable probe drives terrain and aircraft lighting.
export function solarBeam(direct,height,sunY,km,target){
 const tau=1.2*Math.max(0,3/km-3/100)*Math.exp(-Math.max(0,height)/1200);
 const path=tau/Math.sqrt(Math.max(0,sunY)**2+.024**2);
 const gain=Math.exp(-path)/1.8;
 return target.set(direct.r*gain,direct.g*1.18*gain,direct.b*1.34*gain,1-Math.exp(-4*path));
}

// Compare successive local samples, not rounded sun coordinates or the
// moving grid's extrema. A grid recenter can replace an entire distant row.
// The uniforms always receive the current values, including sub-threshold changes.
export function createCloudWeatherKey(){
 let last,revision=0;
 return (weather,sun)=>{
  const p=last,w=weather;
  if(!p||p.visible!==w.visible||p.regional!==w.regional||p.comparison!==w.comparison||
     p.realism!==w.realism||Math.abs(p.base-w.base)>100||Math.abs(p.depth-w.depth)>150||
     Math.abs(p.highBase-w.highBase)>150||Math.abs(p.cover-w.cover)>.05||
     Math.abs(p.midCover-w.midCover)>.05||Math.abs(p.highCover-w.highCover)>.05||
     // Unit-vector chord of about a quarter degree.
     (p.x-sun.x)**2+(p.y-sun.y)**2+(p.z-sun.z)**2>.0044**2)revision++;
  last={...weather,x:sun.x,y:sun.y,z:sun.z};
  return revision;
 };
}

export function createBabylonSky(scene,assets,{localBudget=false,terrainShadows=false}={}){
 const probe=createSkyProbe(assets),profile=createCloudProfile();
 const linear=Constants.TEXTURE_BILINEAR_SAMPLINGMODE;
 const repeat=texture=>{
  texture.wrapU=texture.wrapV=texture.wrapR=Constants.TEXTURE_WRAP_ADDRESSMODE;
  return texture;
 };
 const shape=(bytes,size)=>repeat(new RawTexture3D(new Uint8Array(bytes),size,size,size,
  Constants.TEXTUREFORMAT_RED,scene,false,false,linear));
 const map=({data,width,height},mips=false)=>repeat(new RawTexture(data,width,height,Constants.TEXTUREFORMAT_RGBA,scene,mips,false,
  mips?Constants.TEXTURE_TRILINEAR_SAMPLINGMODE:linear));
 const volume=shape(assets.shape,128),detail=shape(assets.detail,32);
 const nativeWeather=cloudGroups?withCloudGroups(assets.weather,cloudRelief,cloudFine):assets.weather;
 const weatherMap=map(nativeWeather),turbulence=map(assets.turbulence,true);
 const scattering=new RawTexture3D(new Uint16Array(assets.scattering),256,128,32,Constants.TEXTUREFORMAT_RGBA,
  scene,false,false,linear,Constants.TEXTURETYPE_HALF_FLOAT);
 scattering.wrapU=scattering.wrapV=scattering.wrapR=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 const table=(bytes,w,h)=>{
  const texture=new RawTexture(new Uint16Array(bytes),w,h,Constants.TEXTUREFORMAT_RGBA,scene,false,false,linear,Constants.TEXTURETYPE_HALF_FLOAT);
  texture.wrapU=texture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return texture;
 };
 const transmission=table(assets.transmittance,256,64),flux=table(assets.irradiance,64,16);
 const size=192;
 const brick=!cloudVolumes?null:typeof Worker==='undefined'?cumulusBrick(size):
  deferredBrick(size,new Worker(new URL('../clouds/cumulus-worker.js',import.meta.url),{type:'module'}));
 const field=createThermalCloudField({size,thermalCrowns,variedBanks,brick,weatherOnly:thermalWeather});
 const {data,width,height}=field;
 const banks=brick?new RawTexture3D(new Uint8Array(width*height*slices),width,height,slices,Constants.TEXTUREFORMAT_RED,scene,false,false,linear):null;
 if(banks)banks.wrapU=banks.wrapV=banks.wrapR=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 const stride=parcelClouds?4:1;
 const activity=new Uint8Array(width*height*stride);
 const guidance=new RawTexture(activity,width,height,parcelClouds?Constants.TEXTUREFORMAT_RGBA:Constants.TEXTUREFORMAT_RED,scene,false,false,linear);
 function shell(name,fragmentSource,transparent){
  const mesh=CreateBox(name,{size:2},scene);
  mesh.isPickable=false;
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.applyFog=false;
  mesh.alphaIndex=-10000;
  const material=mesh.material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource},{
   shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],
   uniforms:['view','projection','cameraPosition'],needAlphaBlending:transparent
  });
  material.backFaceCulling=false;
  material.disableDepthWrite=true;
  return mesh;
 }
 const enhanced=localBudget&&new URLSearchParams(globalThis.location?.search).get('scenery19')!=='0';
 const beam=new Vector4();
 const sky=shell('Flight atmosphere',enhanced?common+solarAtmosphereWGSL:atmosphere,false),clouds=shell('Cumulus',cumulus,false);
 // The six probe faces cannot share the flight camera's temporal history.
 const reflected=shell('Reflected clouds',common+cloudFieldWGSL+reflectedMarchWGSL,true);
 reflected.layerMask=0x10000000;
 const shadow=shell('Cloud cascades',common+cloudFieldWGSL+mediaWGSL+shadowMarchWGSL,false);
 const blue=new RawTexture3D(new Uint8Array(assets.noise),128,128,64,Constants.TEXTUREFORMAT_RED,
  scene,false,false,Constants.TEXTURE_NEAREST_SAMPLINGMODE);
 const shadowScales=new Vector4();
 sky.material.setTexture('scattering',scattering).setFloat('marineHorizon',0);
 for(const material of [clouds.material,reflected.material,shadow.material])material.setTexture('blueNoise',blue).setTexture('flightVolume',volume).setTexture('detailVolume',detail)
  .setTexture('localWeather',weatherMap).setTexture('turbulence',turbulence);
 const frontTexture=new RawTexture(new Uint8Array(8*frontSize*frontSize),frontSize,2*frontSize,
  Constants.TEXTUREFORMAT_RGBA,scene,false,false,linear);
 frontTexture.wrapU=frontTexture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 const frontGrid=new Vector4();
 for(const mesh of [clouds,reflected,shadow])mesh.material.setTexture('frontMap',frontTexture).setVector4('frontGrid',frontGrid);
 let fronts=null,frontField=null,frontDatum=null;
 function setWeatherFronts(field){
  frontField=field;
  // Keep the original front field in local metres for parcel lookups.
  // Only the GPU copy uses radial heights at the fixed forecast nodes.
  fronts=field?packWeatherFronts(field,frontDatum===null?undefined:cloudShellOffset,frontDatum):null;
  if(!fronts){frontGrid.set(0,0,0,0);return;}
  frontTexture.update(fronts.pixels);
  frontGrid.set(field.x,field.z,1/field.spacing,frontSize);
 }
 const parameters=Object.fromEntries(['baseM','depthM','coverage','amounts','detailAmounts','filterWidth','scales','slope','intercept','street'].map(name=>[name,new Vector4()]));
 for(const [name,value] of Object.entries(parameters)){
  clouds.material.setVector4(name,value);
  reflected.material.setVector4(name,value);
  shadow.material.setVector4(name,name==='scales'?shadowScales:value);
 }
 const rayStep=new Vector4();
 shadow.material.setVector4('rayStep',rayStep);
 for(const material of [clouds.material,reflected.material]){
  material.setTexture('scattering',scattering).setTexture('flightTransmission',transmission)
   .setTexture('skyFlux',flux).setVector4('rayStep',rayStep);
 }
 const guideBounds=field.bounds;
 const visibleBounds=brick?guideBounds.clone():guideBounds;
 for(const material of [clouds.material,reflected.material,shadow.material])material.setTexture('flightGuide',guidance).setVector4('bounds',visibleBounds);
 if(banks)for(const material of [clouds.material,reflected.material,shadow.material])material.setTexture('bankVolume',banks);
 const wind=new Vector4(),light=new Vector4(),layer=new Vector4(),march=new Vector4();
 const solar=new Vector4();
 function createBackdrop(cube){
  const mesh=shell('Mirror landscape',`
   varying ray:vec3f;
   var landscapeSampler:sampler;
   var landscape:texture_cube<f32>;
   @fragment fn main(input:FragmentInputs)->FragmentOutputs {
    let uv=normalize(input.ray)*vec3f(1.,-1.,-1.);
    fragmentOutputs.color=vec4f(textureSampleLevel(landscape,landscapeSampler,uv,0.).rgb,1.);
   }`,false);
  mesh.layerMask=0x10000000;
  mesh.material.setTexture('landscape',cube);
  return mesh;
 }
 const skyModel=createDirectionalSky(assets.scattering);
 const dome=(atmosphereTier||enhanced)?skyModel:null;
 const ridge=localBudget&&(terrainShadows||atmosphereTier===3)?createRidgeLight(scene,dynamicSun):null;
 // The marine surface shares the sky palette and solar beam by reference.
 const marineSky={light,beam,horizon:null};
 const horizon9=terrain9.shadows?createLandscapeHorizon(scene):null;
 const state={horizon9,forestLight:{direct:1,diffuse:1},localBudget,marineSky,ridge,groundEye:new Vector4(),sky,reflected,createBackdrop,solar,wind,layer,march,parameters,
  // The AS 33 lighting rig retains its original profile selection.
  directionalSky:atmosphereTier?dome?.direction:undefined,skyTint:atmosphereTier?dome?.tint:undefined,
  sceneryDirection:dome?.direction,sceneryTint:dome?.tint,roofSky:skyModel.reflection};
 skyFields.set(scene,state);
 // Switch all three rays together. Babylon uses defines as part of the
 // effect cache key, so neither variant needs a per-sample runtime branch.
 const cloudMeshes=[clouds,reflected,shadow];
 const original=cloudMeshes.map(mesh=>mesh.material.shaderPath);
 const profiles={regional:original};
 let selected='regional';
 function selectCloudProfile(comparison,advected=false){
  const next=comparison==='moisture'?'moisture':thermalWeather&&comparison==='convection'?'convection':(comparison==='takram'||comparison==='thermal-map')?'vanilla':thermalWeather&&comparison==='plumes'?'plumes':thermalWeather&&comparison!=='conditions'?'thermal':'regional';
  const key=advected?'m65':next;
  if(key===selected)return;
  state.advected=advected;
  if(next==='moisture')ensureMoistVolume();
  if(next==='convection')ensureWaterGrid();
  if(!profiles[key]){
   const shaders=cloudMarchSources(atmosphereTier,{advected,vanilla:next==='vanilla',moisture:next==='moisture',thermal:next==='thermal',plumes:next==='plumes',convection:next==='convection'});
   profiles[key]=[shaders.cloudMarchWGSL,shaders.reflectedMarchWGSL,shaders.mediaWGSL+shadowMarchWGSL]
    .map((source,i)=>({...original[i],fragmentSource:common+cloudFieldWGSL+source}));
  }
  cloudMeshes.forEach(({material},i)=>{
   material.shaderPath=profiles[key][i];
   material.setDefine('MOIST_VOLUME',next==='moisture');
   material.setDefine('TAKRAM_VANILLA',next==='vanilla'||next==='moisture');
   material.setDefine('CONVECTIVE_VOLUME',next==='convection');
   material.setDefine('PLUME_WEATHER',next==='plumes');
   material.setDefine('THERMAL_WEATHER',next==='thermal');
  });
  state.thermalWeather=next==='thermal'||next==='plumes'||next==='convection';
  // Select the plume resolve independently of the M61 density volume.
  state.setCloudFilters?.(state.thermalWeather,next==='convection',next==='plumes');
  selected=key;
  // The engine label alone cannot distinguish Vanilla from the thermal shaders.
  const canvas=scene.getEngine().getRenderingCanvas();
  if(canvas?.dataset)canvas.dataset.cloudProfile=next;
 }
 const weatherKey=createCloudWeatherKey();
 const pass=scene.getEngine().isWebGPU?createCloudPass(scene,clouds,shell,shadow,state):null;
 const sun=state.sun=new Vector3();
 let previousTime=null,lastSunHeight=null,palette,sourceCount=0,parcelOnly=false;
 // The flight camera is synchronized after weather.update(). Sample its
 // forward axis at draw time to match haze to the sun-facing horizon.
 const forward={x:0,z:0};
 const fogObserver=scene.onBeforeCameraRenderObservable.add(camera=>{
  if(enhanced||!palette?.golden)return;
  const matrix=camera.getWorldMatrix().m;
  forward.x=-matrix[8];forward.z=-matrix[10];
  const {horizon,warm,golden}=palette;
  const tint=horizonColour(horizon,warm,golden,forward,sun);
  scene.fogColor.set(tint.r,tint.g,tint.b);
 });
 let moistGrid,moistTexture,moistCount=0;
 function ensureMoistVolume(){
  if(moistGrid)return;
  moistGrid=createMoistVolume();
  moistTexture=new RawTexture3D(moistGrid.bytes,moistSize,moistSize,moistSlices,Constants.TEXTUREFORMAT_RG,scene,false,false,linear);
  moistTexture.wrapU=moistTexture.wrapV=moistTexture.wrapR=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  for(const {material} of cloudMeshes)material.setTexture('moistWater',moistTexture);
 }
 let waterGrid,waterTexture;
 function ensureWaterGrid(){
  if(waterGrid)return;
  waterGrid=createConvectiveVolume(size);
  waterTexture=new RawTexture3D(waterGrid.bytes,size,size,convectionSlices,Constants.TEXTUREFORMAT_RED,scene,false,false,linear);
  waterTexture.wrapU=waterTexture.wrapV=waterTexture.wrapR=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  for(const {material} of cloudMeshes)material.setTexture('convectiveWater',waterTexture);
 }
 const transition=createPlumeTransition();
 let thermalMap,mapPending,mapInUse=false;
 function setSoaringClouds(sources,focus,depth,comparison){
  if(comparison==='thermal-map'||comparison==='moisture'){
   // Publish once after the frame's wind integration. Several physics
   // updates can fall in the same draw during an accelerated crossing.
   mapPending={sources,focus};
   transition(null);
   return sources.length;
  }
  mapPending=null;
  const convection=thermalWeather&&comparison==='convection';
  if(convection)ensureWaterGrid();
  if(convection||comparison==='plumes')sources=transition(sources,focus,previousTime);
  else transition(null);
  const count=convection?waterGrid.update(sources,focus,depth,guideBounds):field.update(sources,focus,depth,parcelClouds?activity:null,comparison==='plumes');
  const physical=!!count&&sources.every(s=>Number.isFinite(s.cloudSupply));
  const street=sources?.find(s=>s.streetOrganization>0&&s.streetSpacing>0);
  if(street)parameters.street.set(Math.cos(street.cloudAngle),Math.sin(street.cloudAngle),
   2*Math.PI/street.streetSpacing,street.streetOrganization);
  else parameters.street.set(0,0,0,0);
  if(count&&!thermalWeather)smoothActivity(data,width,height,1/guideBounds.z,activity,stride);
  // Publish density, coverage and world coordinates together. reset()
  // invalidates the callback before the next write to the shared guide.
  function publish(bytes){
   sourceCount=count;
   parcelOnly=physical;
   if(!count)return;
   if(banks){
    visibleBounds.copyFrom(guideBounds);
    banks.update(bytes);
   }
   if(convection)waterTexture.update(waterGrid.bytes);
   else guidance.update(activity);
  }
  if(count&&brick?.submit)brick.submit(publish);
  else publish(brick?.bytes);
  return count;
 }
 function update({sunDirection,time=0,weather={},elevation=0,position,altitude=0,skyScale=1.15,temporalUpscale=true}){
  const {cover=.38,base=1600,depth=1450,highCover=.18,highBase=6500,midCover=0,
   visibility=95,windKts=12,windFrom=260,quality='medium',rendering='volumetric',realism=.86}=weather;
  sun.set(sunDirection.x,sunDirection.y,sunDirection.z);
  if(lastSunHeight!==sun.y){
   lastSunHeight=sun.y;
   palette=skyPalette(sun.y);
   // Lift the shared airlight in linear space before conversion.
   // Sea, sky, clouds and terrain all meet at the same horizon.
   if(cloudDepthLight){
    const {horizon,highSun}=palette;
    horizon.r*=1+.10*highSun;
    horizon.g*=1+.26*highSun;
    horizon.b*=1+.57*highSun;
   }
   for(const color of [palette.zenith,palette.upper,palette.horizon,palette.warm])color.toGammaSpaceToRef(color,true);
  }
  const {daylight,highSun,golden,horizon}=palette;
  marineSky.horizon=horizon;
  const km=Math.max(10,Math.min(150,visibility)),clear=Math.max(0,Math.min(1,(km-105)/40));
  scene.fogMode=Constants.FOGMODE_EXP2;
  scene.fogDensity=1.4*(1-.3*clear*clear*(3-2*clear))/(km*1000);
  scene.fogColor.set(horizon.r,horizon.g,horizon.b);
  // Integrate velocity instead of multiplying it by absolute page time. A
  // change to the wind slider should never teleport the weather overhead.
  const bearing=(windFrom+180)*Math.PI/180;
  const changed=!!state.advected!==!!weather.advected;
  const dt=changed?0:time-(previousTime??time);
  const drift=dt*windKts*.514444;
  previousTime=time;
  wind.z=Math.sin(bearing);wind.w=-Math.cos(bearing);
  if(changed||weather.advected&&dt<0)wind.x=wind.y=0;
  if(weather.advected){
   const v=weather.cloudWind;
   if(v&&dt>0){wind.x+=v.x*dt;wind.y+=v.z*dt;}
  }else{
   wind.x+=wind.z*drift;wind.y+=wind.w*drift;
  }
  light.set(daylight,highSun,golden,km);
  for(const material of [sky.material,clouds.material,reflected.material,shadow.material]){
   material.setVector3('sun',sun).setVector4('wind',wind).setVector4('light',light).setColor3('horizon',horizon);
  }
  state.elevation=elevation;
  for(const material of [clouds.material,reflected.material,shadow.material])material.setFloat('datum',elevation);
  const lighting=probe.sample(sun,elevation+altitude);
  if(enhanced)sky.material.setVector4('solarBeam',solarBeam(lighting.direct,elevation+altitude,sun.y,km,beam));
  const transmission=cloudDaylight(cover,midCover,highCover,depth);
  state.daylight=transmission;
  state.slopeContrast=norwegianDaylight?slopeContrast(transmission.direct,sun.y,km):transmission.direct;
  state.skyIrradiance=lighting.sky;
  skyModel.update(sun,elevation+altitude,transmission.direct);
  if(dome){
   if(atmosphereTier===3){
    // The clear-sky spectrum already enters the hemispheric irradiance.
    // Use only a small residual colour for surfaces with their own light rigs.
    const c=dome.tint;
    c.set(1+.38*(c.x-1),1+.38*(c.y-1),1+.38*(c.z-1));
   }
   lighting.directionalSky=dome.direction;
   lighting.skyTint=dome.tint;
  }
  sky.material.setFloat('elevation',elevation);
  for(const material of [clouds.material,reflected.material])material.setFloat('skyScale',skyScale);
  // The ray intervals must enclose every deck, even when the observer
  // is under clear skies. The shader clips to the local column per step.
  const moist=weather.comparison==='moisture';
  const coupled=moist||weather.comparison==='thermal-map';
  const datum=coupled?elevation:null;
  if(frontDatum!==datum){
   frontDatum=datum;
   if(frontField)setWeatherFronts(frontField);
  }
  // A uniform preset has one shared shell. Match the physical base
  // overhead each frame, leaving only the local slope across a cloud.
  const offset=datum!==null&&!fronts&&position?cloudShellOffset(position.x,position.z,base+elevation):0;
  const floor=fronts?.base??(base+offset),span=fronts?.depth??depth;
  const lowMax=fronts?.low??cover,midMax=fronts?.mid??midCover;
  const layers=profile({base:floor,depth:span,highBase,highCover:fronts?.high??highCover,midCover:midMax});
  const fill=(key,fn)=>parameters[key].set(fn(layers[0]),fn(layers[1]),fn(layers[2]),fn(layers[3]));
  fill('baseM',l=>l.altitude);
  fill('depthM',l=>Math.max(0.001,l.height));
  fill('amounts',l=>l.shapeAmount);
  fill('detailAmounts',l=>l.shapeDetailAmount);
  fill('filterWidth',l=>l.coverageFilterWidth);
  fill('slope',l=>l.densityProfile.linearTerm);
  fill('intercept',l=>l.densityProfile.constantTerm);
  const cumulusCover=nativeCumulusCoverage(cover);
  parameters.coverage.set(cumulusCover,cumulusCover,highCover,midCover);
  parameters.scales.set(lowMax>0?layers[0].densityScale:0,lowMax>0?layers[1].densityScale:0,layers[2].densityScale,layers[3].densityScale);
  const tier=rendering==='performance'?'low':quality;
  rayStep.set(...(raySteps[tier]??raySteps.medium));
  const steps=rendering==='performance'?100:tier==='low'?200:300;
  selectCloudProfile(weather.comparison,weather.advected);
  if(!moist)moistCount=0;
  if(coupled){
   if(mapPending){
    thermalMap??=createThermalWeatherMap(nativeWeather);
    const {sources,focus}=mapPending;
    const {dirty,count}=thermalMap.update(sources,focus,depth,elevation,wind,cover,frontField);
    if(dirty)weatherMap.update(thermalMap.data);
    if(moist){
     moistCount=moistGrid.update(sources,focus,depth,cover,frontField,visibleBounds);
     if(moistCount)moistTexture.update(moistGrid.bytes);
    }
    mapInUse=count>0;
    mapPending=null;
   }
  }else if(mapInUse){
   weatherMap.update(nativeWeather.data);
   mapInUse=false;
  }
  const influence=selected==='vanilla'||!sourceCount||weather.comparison==='conditions'?0:1-cover**4;
  // A dry foot can still mask an old shelf. Keep the volume enabled
  // at zero inflow, with no appreciable effect on nearby background.
  const parcelWeight=moist?(moistCount?Math.max(.0001,moistGrid.confidence):0):(state.thermalWeather||parcelOnly)?Math.min(1,influence*1.12):0;
  clouds.material.setFloat('parcelWeight',parcelWeight);
  reflected.material.setFloat('parcelWeight',parcelWeight);
  shadow.material.setFloat('parcelWeight',parcelWeight);
  reflected.isVisible=clouds.isVisible=(lowMax>0 && span>0)||midMax>0||(fronts?.high??highCover)>0;
  shadowScales.copyFrom(parameters.scales);shadowScales.z=0;
  reflected.material.setVector4('layer',layer).setVector4('march',march);
  shadow.material.setVector4('layer',layer).setVector4('march',march);
  pass?.update(rendering==='performance'?'low':quality,temporalUpscale,
   cloudBands?weatherKey({base,depth,cover,midCover,highCover,highBase,realism,
    comparison:weather.comparison,visible:clouds.isVisible,regional:!!fronts},sun):
   [base,depth,cover,midCover,highCover,highBase,realism,weather.comparison,sun.x.toFixed(3),sun.y.toFixed(3),sun.z.toFixed(3)].join('/'));
  // Oblique light still casts shadows across the valley in the evening.
  const solarWeight=dynamicSun?smoothSunWeight(sun.y):Math.max(0,(sun.y-.05)/.26);
  const strength=Math.min(1,solarWeight,Math.max(midMax/.12,Math.min(lowMax/.12,span/220)))*(fronts?1:1-cover**4);
  solar.set(sun.x,sun.y,sun.z,strength);
  clouds.material.setVector4('layer',layer.set(floor,span,nativeCumulusCoverage(cover),scene.fogDensity))
   .setVector4('march',march.set(steps,Math.min(km*1300,quality==='low'?20000:quality==='medium'?25000:45000),realism,influence));
  return {daylight,highSun,golden,lighting,...transmission};
 }
 function dispose(){
  horizon9?.dispose();
  ridge?.dispose();
  if(pass)pass.dispose();else{shadow.material.dispose();shadow.dispose();}
  skyFields.delete(scene);
  scene.onBeforeCameraRenderObservable.remove(fogObserver);
  for(const mesh of [sky,clouds,reflected]){
   mesh.material.dispose();
   mesh.dispose();
  }
  moistTexture?.dispose();waterTexture?.dispose();brick?.dispose?.();banks?.dispose();field.dispose();probe.dispose();
  for(const texture of [frontTexture,blue,guidance,volume,detail,weatherMap,turbulence,scattering,transmission,flux])texture.dispose();
 }
 const prepareFrame=ridge?camera=>{ridge.update(sun);pass?.prepareFrame(camera);}:pass?.prepareFrame;
 return {update,prepareFrame,horizon9,forestLight:state.forestLight,ridge,setSoaringClouds,setWeatherFronts,dispose,directionalSky:state.directionalSky};
}

export function skyForScene(scene){return skyFields.get(scene);}
