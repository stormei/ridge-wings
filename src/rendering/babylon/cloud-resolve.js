import {m78} from '../../scenery/bjorli/field-features.js';
import {cloudVolumes} from './soaring-daylight.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {MeCloudShadow} from './as33-cloud.js';
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender.js';
import {Matrix,Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {MultiRenderTarget} from '@babylonjs/core/Materials/Textures/multiRenderTarget.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {gameplayCloudResolution} from '../clouds/gameplay-cloud-budget.js';

import {CascadedShadowMaps} from './cascades/CascadedShadowMaps.js';
import {frameOffset,temporalShader} from './cloud-temporal.js';
import {cloudCascadeSize} from './cloud-shadow.js';
import {atmosphereTier,regionalLight,cloudEdges,cloudCrowns} from './atmosphere-profile.js';

// Premultiplied colour and opacity-weighted distance have identical
// footprints. Interpolating them together keeps thin edges at cloud depth.
export const cloudCompositeShader=(thermal=false,edges=cloudEdges,crowns=cloudCrowns,convection=false,plumes=false)=>`
varying ray: vec3f;
uniform viewport: vec2f;
var cloudColorSampler: sampler;
var cloudColor: texture_2d<f32>;
var cloudRangeSampler: sampler;
var cloudRange: texture_2d<f32>;
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let uv=fragmentInputs.position.xy/uniforms.viewport;
 let cloud=textureSampleLevel(cloudColor,cloudColorSampler,uv,0.0);
 // Cloud radiance already includes shadowed air to the front depth.
 // A second screen-space attenuation would darken the clear sky as well.
 let alpha=cloud.a;
 if(alpha<0.003){discard;}
 // Clear pixels never need a depth comparison against the landscape.
 let weightedDepth=textureSampleLevel(cloudRange,cloudRangeSampler,uv,0.0).r;
 let range=weightedDepth/alpha;
 let eyeOffset=(uniforms.view*vec4f(normalize(input.ray)*range,0.0)).xyz;
 let clip=uniforms.projection*vec4f(eyeOffset,1.0);
 fragmentOutputs.fragDepth=clamp(clip.z/clip.w,0.0,1.0);
 ${edges?`// Steepen the visible silhouette only after unpremultiplying.
 // Air shafts alone contribute at most .22 alpha. Leave them intact.
 ${crowns?`${thermal?`// Thermal clouds already resolve coverage in the Bayer pass.
 // Preserve partial transmission here, including the shaft contribution.
 let distant=smoothstep(1600.,5600.,range);
 ${plumes?`// Steepen the resolved silhouette through the middle distance.
 // Gain below .78 keeps the mapping monotone at both endpoints.
 let t=saturate((alpha-.22)/.78);
 let coverage=alpha+(.72-.36*distant)*t*(1.-t)*(2.*t-1.);`:convection?`// Recover the nearby silhouette once, after history has settled.
 // The monotone curve leaves the shaft-only range and solid cores intact.
 let t=saturate((alpha-.22)/.78);
 let coverage=alpha+.56*(1.-smoothstep(1400.,3200.,range))*t*(1.-t)*(2.*t-1.);`:'let coverage=alpha;'}`:`let rim=min(alpha,.22)+.78*smoothstep(.31,.66,alpha);
 let farCoverage=mix(alpha,rim,.90);
 // Thin edges should transmit sky light up close. Retain M40 at distance.
 let nearRim=min(alpha,.22)+.78*smoothstep(.22,.93,alpha);
 let nearCoverage=mix(alpha,nearRim,.28);
 let distant=smoothstep(1600.,5600.,range);
 let coverage=mix(nearCoverage,farCoverage,distant);`}
 // Neutral skylight fills the dark underside of nearby water clouds.
 // Keep transparent shafts and highlights on their original colour.
 let rgb=cloud.rgb/alpha;
 let grey=dot(rgb,vec3f(.2126,.7152,.0722));
 let fill=(1.-distant)*smoothstep(.22,.75,alpha)*(1.-smoothstep(.33,.79,grey));
 let shaded=mix(rgb,vec3f(grey),.35*fill)*(1.+.28*fill);`:`let rim=.22+.78*smoothstep(.23,.76,alpha);
 let coverage=mix(alpha,rim,.85*smoothstep(.22,.32,alpha));`}
 fragmentOutputs.color=vec4f(${crowns?'shaded':'cloud.rgb/alpha'},coverage);`:'fragmentOutputs.color=vec4f(cloud.rgb/alpha,alpha);'}
}
`;

const bjorliCaps=[.5,.60,.72,.92];
export function temporalSize(w,h,quality,upscale,localBudget=false,tier=atmosphereTier,volumes=cloudVolumes){
 const scale=volumes&&quality==='low'&&upscale ? .38 : Math.min(localBudget ? bjorliCaps[tier]??.5 : 1,gameplayCloudResolution(quality));
 const factor=upscale?4:1;
 // Only the march needs complete Bayer blocks. The temporal history
 // keeps the requested image size, including a partial last row/column.
 const output={width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
 return {width:Math.ceil(output.width/factor),height:Math.ceil(output.height/factor),factor,output};
}

// A plume pixel is reprojected through the previous view-projection
// matrix. The near plane does not change its sky ray. Keep overlapping
// pixels on moderate zoom changes, but discard history at a hard cut.
export function compatiblePlumeView(previousFov,fov,alignment){
 if(!previousFov||alignment<=.94)return false;
 const ratio=Math.tan(fov*Math.PI/360)/Math.tan(previousFov*Math.PI/360);
 return ratio>=.65&&ratio<=1/.65;
}

export function createCascadeRig(tier=atmosphereTier){
 const side=cloudCascadeSize(tier);
 return new CascadedShadowMaps({cascadeCount:2,mapSize:new Vector2(side,side),maxFar:30000,
  splitLambda:.65,fade:true});
}

// These matrices are bound by reference. Advance exactly once per rendered
// weather frame, independently of any mirror or canopy cameras.
export function createCloudMotion(){
 const clip=Matrix.Identity(),basis=Matrix.Identity(),previousVP=Matrix.Identity(),rayBasis=Matrix.Identity();
 return {previousVP,rayBasis,advance(camera){
  // Rays transform from clip to camera to world, with no eye translation.
  basis.copyFrom(camera.world).setTranslationFromFloats(0,0,0);
  camera.inverseProjection.multiplyToRef(basis,rayBasis);
  previousVP.copyFrom(clip);
  camera.view.multiplyToRef(camera.projection,clip);
 }};
}

// A time-of-day cut moves both the optical-depth atlas and cloud lighting.
// Keep ordinary solar motion coherent and discard stale daylight at night.
export function compatibleCloudLight(previous,sun,enabled){
 return previous.w===Number(enabled)&&previous.x*sun.x+previous.y*sun.y+previous.z*sun.z>.99996;
}

export function createCloudPass(scene,clouds,shell,shadow,state){
 const engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 const resolve=shell('Cloud composite',cloudCompositeShader(),true);
 const csm=createCascadeRig();
 const viewport=new Vector2(),drift=new Vector2(),wind=new Vector2();
 const motion=createCloudMotion();
 const matrices=csm.cascades.map(c=>c.matrix),inverses=csm.cascades.map(c=>c.inverseMatrix);
 const priorLight=new Vector4();
 const previous=matrices.map(()=>Matrix.Identity());
 const params=new Vector4(),view=new Vector4(),eye=new Vector3(),lastForward=new Vector3();
 const historyMeshes=[],weatherTargets=[];
 const half=Constants.TEXTURETYPE_HALF_FLOAT,linear=Constants.TEXTURE_BILINEAR_SAMPLINGMODE;
 function target(name,mesh,width,height,atlas,history=false){
  mesh.layerMask=0x10000000;
  // Shadow front distance already lives in the first attachment.
  // Store just the two half-float velocity components alongside it.
  const motionFormat=atlas?Constants.TEXTUREFORMAT_RG:Constants.TEXTUREFORMAT_RGBA;
  const t=atlas&&history?new RenderTargetTexture(name,{width,height},scene,{
   type:half,samplingMode:linear,generateDepthBuffer:false,generateMipMaps:false,doNotChangeAspectRatio:true
  }):new MultiRenderTarget(name,{width,height},2,scene,{
   // Only the volume needs a second history attachment for range.
   formats:[Constants.TEXTUREFORMAT_RGBA,history?Constants.TEXTUREFORMAT_RED:motionFormat],
   types:[half,half],samplingModes:[linear,linear],generateDepthBuffer:false,doNotChangeAspectRatio:true
  });
  weatherTargets.push(t);
  t.renderList=[mesh];t.renderParticles=false;t.clearColor=new Color4(0,0,0,0);
  return t;
 }
 function pipeline(mesh,atlas,width,height){
  const name=mesh.name;
  const current=target(name+' motion',mesh,width,height,atlas);
  const filter=shell(name+' temporal reconstruction',temporalShader(atlas),false);
  historyMeshes.push(filter);
  if(!atlas){
   const composite=resolve.material.shaderPath;
   const standard=filter.material.shaderPath;
   let thermalFilterPath,thermalPath,convectionPath,plumePath,convectionComposite,plumeComposite;
   state.setCloudFilters=(thermal,convection=false,plumes=false)=>{
    state.plumeHistory=plumes;
    if(thermal)thermalPath??={...composite,fragmentSource:cloudCompositeShader(true)};
    if(convection)convectionComposite??={...composite,fragmentSource:cloudCompositeShader(true,cloudEdges,cloudCrowns,true)};
    if(plumes)plumeComposite??={...composite,fragmentSource:cloudCompositeShader(true,cloudEdges,cloudCrowns,false,true)};
    resolve.material.shaderPath=plumes?plumeComposite:convection?convectionComposite:thermal?thermalPath:composite;
    resolve.material.setDefine('PLUME_COVERAGE',plumes);
    resolve.material.setDefine('CONVECTION_COVERAGE',convection);
    resolve.material.setDefine('THERMAL_COVERAGE',thermal);
    if(thermal)thermalFilterPath??={...standard,fragmentSource:temporalShader(false,atmosphereTier,regionalLight,cloudEdges,undefined,cloudCrowns,true)};
    if(convection)convectionPath??={...standard,fragmentSource:temporalShader(false,atmosphereTier,regionalLight,cloudEdges,undefined,cloudCrowns,true,true)};
    if(plumes)plumePath??={...standard,fragmentSource:temporalShader(false,atmosphereTier,regionalLight,cloudEdges,undefined,cloudCrowns,true,false,true)};
    filter.material.shaderPath=plumes?plumePath:convection?convectionPath:thermal?thermalFilterPath:standard;
    filter.material.setDefine('CONVECTION_FILTER',convection);
    filter.material.setDefine('PLUME_PARALLAX',plumes);
    filter.material.setDefine('PLUME_FILTER',thermal);
   };
  }
  const buffers=[0,1].map(i=>target(name+' history '+i,filter,width,height,atlas,true));
  scene.flightGraph?.register(current,atlas?'cloudShadow':'cloud');
  for(const t of buffers)scene.flightGraph?.register(t,atlas?'cloudShadowResolve':'cloudResolve');
  scene.customRenderTargets.push(current,buffers[0]);
  const temporal=new Vector4();
  let write=0,initialized=false;
  function activate(size,valid,phase){
   const output=buffers[write],history=buffers[1-write];
   if(size && (current.getRenderWidth()!==size.width||current.getRenderHeight()!==size.height||
    output.getRenderWidth()!==size.output.width||output.getRenderHeight()!==size.output.height)){
    current.resize(size);
    for(const t of buffers)t.resize(size.output);
    initialized=false;
   }
   const index=scene.customRenderTargets.indexOf(current);
   scene.customRenderTargets[index+1]=output;
   filter.material.setTexture('currentColor',current.textures[0]).setTexture('currentMotion',current.textures[1])
    .setTexture('previousColor',atlas?history:history.textures[0])
    .setVector4('temporal',temporal.set(initialized&&valid?1:0,size?.factor??1,phase,atlas?.01:.1));
   if(!atlas)filter.material.setTexture('previousRange',history.textures[1]);
   initialized=filter.material.isReady(filter)&&mesh.material.isReady(mesh);
   write=1-write;
   return output;
  }
  return {activate,dispose(){for(const t of [current,...buffers])t.dispose();}};
 }
 const side=csm.mapSize.x;
 const shadows=pipeline(shadow,true,2*side,side),color=pipeline(clouds,false,4,4);
 // Use the smaller motion pass, which already samples the active atlas.
 const neutral=new Float32Array([1]);
 if(engine.isWebGPU){
  state.aircraftShadow=new MeCloudShadow();
  state.cloudTransmission=new RawTexture(neutral,1,1,
   Constants.TEXTUREFORMAT_RED,scene,false,false,Constants.TEXTURE_NEAREST_SAMPLINGMODE,
   Constants.TEXTURETYPE_FLOAT,Constants.TEXTURE_CREATIONFLAG_STORAGE);
  clouds.material.setTexture('aircraftSun',state.cloudTransmission);
  // ShaderMaterial keeps these references live through MePass.begin.
  state.aircraftShadow.bind(clouds.material);
 }
 // Babylon binds cameraPosition from each target's active camera.
 // March and reconstruction must use the world frame of previousVP,
 // including both history buffers when the read/write roles alternate.
 state.setCloudCamera=camera=>{
  for(const target of weatherTargets)target.activeCamera=camera;
 };
 const shadowLayer=new Vector4(),raster=new Vector4(),shaftSteps=new Vector2();
 let phase=0,lastKey='',quality='high',upscale=true,signature='',lastNear=0,lastFov=0;
 function update(preset,temporalUpscale,weatherKey){
  quality=preset;upscale=temporalUpscale;signature=weatherKey;
  // No march runs under clear skies. Forget the preceding shadow once,
  // without a per-frame upload or a readback.
  if(resolve.isVisible&&!clouds.isVisible)state.cloudTransmission?.update(neutral);
  if(!clouds.isVisible)lastKey='';
  resolve.isVisible=clouds.isVisible;
 }
 function prepareFrame(camera){
  const w=scene.flightScenery?.width??engine.getRenderWidth(true),h=scene.flightScenery?.height??engine.getRenderHeight(true);
  const size=temporalSize(scene.flightScenery?.cloudWidth??w,scene.flightScenery?.cloudHeight??h,quality,upscale,state.localBudget,atmosphereTier,cloudVolumes||state.thermalWeather);
  const {sun,wind:offset,parameters:p,layer,march,solar}=state;
  // Several thermal quality levels share the same capped ray grid.
  // Changing only the step count must not discard all sixteen phases.
  // The landscape may resize independently of the cloud history.
  const key=(state.advected?'m65/':'')+(state.plumeHistory?
   ['plumes',size.output.width,size.output.height,signature,upscale].join('/'):
   [w,h,size.output.width,size.output.height,state.thermalWeather?'thermal':quality,signature,upscale,camera.fov].join('/'));
  const {forward}=camera;
  // The reference reconstructs the world-space cloud front and lets
  // variance clipping handle wind. Reset on large weather discontinuities.
  const metresPerWindUnit=.000018/.000011118;
  if(state.advected)drift.set(offset.x-wind.x,offset.y-wind.y);
  else drift.set((offset.x-wind.x)*metresPerWindUnit,(wind.y-offset.y)*metresPerWindUnit);
  const alignment=Vector3.Dot(lastForward,forward);
  const viewMatches=state.plumeHistory?compatiblePlumeView(lastFov,camera.fov,alignment):
   alignment>.94&&camera.near===lastNear;
  const lightMatches=compatibleCloudLight(priorLight,sun,solar.w>0);
  priorLight.set(sun.x,sun.y,sun.z,Number(solar.w>0));
  const valid=lightMatches&&lastKey===key&&viewMatches&&Vector3.Distance(eye,camera.position)<100&&Math.hypot(drift.x,drift.y)<120;
  if(!valid)phase=0;
  state.groundEye.set(camera.position.x,camera.position.y,camera.position.z,state.elevation);
  eye.copyFrom(camera.position);lastForward.copyFrom(forward);lastNear=camera.near;lastFov=camera.fov;
  wind.set(offset.x,offset.y);lastKey=key;
  // Preserve the old atlas transforms before the rig updates its matrices in place.
  for(let i=0;i<matrices.length;i++)previous[i].copyFrom(matrices[i]);
  csm.update(camera,sun,1e6-999000*sun.y);
  const v=camera.view.m;
  view.set(v[2],v[6],v[10],v[14]+camera.near);
  const bottom=Math.min(layer.x,p.scales.w>0?p.baseM.w:Infinity);
  const top=Math.max(layer.x+layer.y,p.scales.w>0?p.baseM.w+p.depthM.w:0);
  params.set(top,solar.w>0?1/Math.max(.025,sun.y):0,csm.cascades[0].interval.y*(csm.far-camera.near),csm.far-camera.near);
  shadow.material.setMatrix('invNear',inverses[0]).setMatrix('invFar',inverses[1])
   .setMatrix('prevNear',previous[0]).setMatrix('prevFar',previous[1])
   .setVector4('shadowLayer',shadowLayer.set(bottom,top,quality==='cinematic'?28:22,quality==='low'||quality==='medium'?1e-4:1e-5))
   .setFloat('noiseFrame',phase);
  shadow.isVisible=solar.w>0;
  const atlas=shadows.activate(null,valid,phase%16);
  state.atlas=atlas;state.matrices=matrices;state.params=params;state.view=view;
  const [x,y]=upscale?frameOffset(phase):[1.5,1.5];
  motion.advance(camera);
  // Keep the final partial Bayer block padded. Its rays must land on
  // the same history pixel centres as those in every complete block.
  const rw=atmosphereTier||regionalLight?size.output.width/size.factor:size.width;
  const rh=atmosphereTier||regionalLight?size.output.height/size.factor:size.height;
  clouds.material.setVector4('raster',raster.set(rw,rh,(x-1.5)/4,(y-1.5)/4))
   .setMatrix('previousVP',motion.previousVP).setMatrix('rayBasis',motion.rayBasis).setFloat('blockSize',size.factor)
   .setVector2('shaftSteps',shaftSteps.set(m78&&quality==='high'?80:50,quality==='cinematic'?1.004:1.005))
   .setFloat('shafts',solar.w>0 && march.z>.72 && ['high','cinematic'].includes(quality)?1:0);
  for(const m of [clouds.material,state.reflected.material])m.setFloat('noiseFrame',phase)
   .setMatrix('shadowNear',matrices[0]).setMatrix('shadowFar',matrices[1])
   .setVector4('shadowView',view).setVector4('shadowParams',params).setTexture('cloudAtlas',atlas);
  const output=color.activate(size,valid,phase%16);
  resolve.material.setTexture('cloudColor',output.textures[0]).setTexture('cloudRange',output.textures[1])
   .setVector2('viewport',viewport.set(w,h));
  if(canvas){
   canvas.dataset.cloudResolution=size.output.width+'x'+size.output.height;
   canvas.dataset.cloudMarch=size.width+'x'+size.height;
   canvas.dataset.cloudTemporal=upscale?'bayer-4x4':'taa';
   canvas.dataset.cloudHistory=valid?'reproject':'reset';
   canvas.dataset.cloudPhase=String(phase%16);
   canvas.dataset.cloudCascades='2x'+side;
  }
  phase=(phase+1)%64;
 }
 return {update,prepareFrame,dispose(){
  delete state.setCloudCamera;
  color.dispose();shadows.dispose();
  state.cloudTransmission?.dispose();
  delete state.cloudTransmission;
  delete state.aircraftShadow;
  for(const mesh of [resolve,shadow,...historyMeshes]){mesh.material.dispose();mesh.dispose();}
 }};
}
