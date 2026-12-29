import {Matrix,Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Plane} from '@babylonjs/core/Maths/math.plane.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {LabSurface} from '../scenery/water/lab-surface.js';
import {createWaveRaster} from '../scenery/water/raster-pass.js';
import {linear} from '../scenery/airfield/ground.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';
import {createWaterSpectrum,WATER_WAVE_COUNT} from './showcase-water-spectrum.js';
import {createWaterReflectionComposite} from './showcase-water-reflection.js';
export const FJORD_BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
export function featherFjordMask(data,size,radius=3){
 const distance=new Float32Array(data.length);for(let i=0;i<data.length;i++)distance[i]=data[i]?radius:0;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x;if(x)distance[i]=Math.min(distance[i],distance[i-1]+1);if(y)distance[i]=Math.min(distance[i],distance[i-size]+1);}
 for(let y=size-1;y>=0;y--)for(let x=size-1;x>=0;x--){const i=y*size+x;if(x<size-1)distance[i]=Math.min(distance[i],distance[i+1]+1);if(y<size-1)distance[i]=Math.min(distance[i],distance[i+size]+1);}
 return Uint8Array.from(distance,d=>{const u=Math.min(1,Math.max(0,d/radius));return Math.round(255*u*u*(3-2*u));});
}
export function createFjordMask(heightAt,size=512){
 const b=FJORD_BOUNDS,scale=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),data=new Uint8Array(size*size),wet=new Uint8Array(size*size);
 // Flood only connected sea-level cells, not inland lakes or low valleys.
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const lon=b.west+(x+.5)/size*(b.east-b.west),lat=b.south+(y+.5)/size*(b.north-b.south);
  const elevation=heightAt((lon-SHOWCASE_SITE.lon)*scale,(SHOWCASE_SITE.lat-lat)*111320);
  wet[y*size+x]=Number.isFinite(elevation)&&elevation<=1?1:0;
 }
 const queue=[];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if((x===0||y===0||x===size-1||y===size-1)&&wet[y*size+x]){data[y*size+x]=255;queue.push(y*size+x);}
 for(let i=0;i<queue.length;i++){
  const p=queue[i],x=p%size,y=Math.floor(p/size);
  for(const n of [x>0?p-1:-1,x<size-1?p+1:-1,y>0?p-size:-1,y<size-1?p+size:-1])if(n>=0&&wet[n]&&!data[n]){data[n]=255;queue.push(n);}
 }
 return data;
}
export function createShowcaseFjord(scene,heightAt,terrainReady,excludeTerrainWater=()=>{},renderClouds=()=>null,options={}){
 const b=FJORD_BOUNDS,scale=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const width=(b.east-b.west)*scale,height=(b.north-b.south)*111320;
 const mesh=options.geometry?new Mesh('Fjord',scene):CreatePlane('Fjord',{width,height},scene);
 if(options.geometry)options.geometry.applyToMesh(mesh);
 mesh.metadata={adaptivePlane:!options.geometry};
 const viewerProjection={value:true};
 const reflectionSize=options.reflectionSize??1024;
 const gameplayShading=!!options.geometry||!!options.gameplayShading;
 const captureCamera=new FreeCamera('Reflected water view',Vector3.Zero(),scene);
 const reflector=new RenderTargetTexture('Reflected scenery',reflectionSize,scene,{
  generateMipMaps:false,generateDepthBuffer:true,type:Constants.TEXTURETYPE_HALF_FLOAT,doNotChangeAspectRatio:true
 });
 reflector.activeCamera=captureCamera;
 if(scene.getEngine().getCaps().depthTextureExtension)reflector.createDepthStencilTexture();
 const depth=reflector.depthStencilTexture?new Texture(null,scene,{internalTexture:reflector.depthStencilTexture}):null;
 const projection={value:Matrix.Identity()},raster=options.raster??createWaveRaster(scene);
 const reflectionComposite=createWaterReflectionComposite(scene,reflectionSize,{gameplay:gameplayShading,physical:false,separateTerrain:false});
 const cloudMap={value:null},cloudReady={value:0};
 const reflectionViewProjection={value:Matrix.Identity()},reflectionInverseViewProjection={value:Matrix.Identity()};
 const material=mesh.material=new LabSurface(scene);
 material.userData.setSeparatedWaterReflection=enabled=>reflectionComposite.setSeparated(enabled);
 material.color=linear(gameplayShading?0x17292e:0x102532);
 if(!options.geometry)material.zOffset=material.zOffsetUnits=-2;
 const time={value:0},mask={value:null};let disposed=false,loaded=false;
 const windRoughness={value:Math.sqrt(7/15)};
 const windDirection={value:new Vector2(Math.sin(80*Math.PI/180),-Math.cos(80*Math.PI/180))};
 // Apply weather to lighting, not to the already weather-aware reflection.
 const weatherDirect={value:1},weatherDiffuse={value:1};
 let lastWeatherTime=null;
 const spectrum=createWaterSpectrum(7,260);
 const waves={value:spectrum.map(w=>new Vector4(w.x,w.z,w.slope,w.phase))};
 material.onBeforeCompile=shader=>{
  shader.uniforms.fjordTime=time;shader.uniforms.fjordMask=mask;
  shader.uniforms.fjordWindRoughness=windRoughness;
  shader.uniforms.fjordWindDirection=windDirection;
  shader.fragmentShader='uniform vec2 fjordWindDirection;\n'+shader.fragmentShader;
  shader.fragmentShader='uniform float fjordWindRoughness;\n'+shader.fragmentShader;
  shader.uniforms.fjordWeatherDirect=weatherDirect;
  shader.uniforms.fjordWeatherDiffuse=weatherDiffuse;
  // A 512px gameplay reflection must not use the same mip footprint as the
  // 1024px showcase capture: that doubled the apparent reflection blur.
  shader.uniforms.fjordReflectionLodBias={value:Math.log2(reflectionSize/1024)};
  shader.uniforms.fjordGameplay={value:gameplayShading?1:0};
  shader.fragmentShader='uniform float fjordGameplay;\n'+shader.fragmentShader;
  shader.fragmentShader='uniform float fjordReflectionLodBias;\n'+shader.fragmentShader;
  shader.fragmentShader='uniform float fjordWeatherDirect;uniform float fjordWeatherDiffuse;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   reflectedLight.directDiffuse*=fjordWeatherDirect;
   reflectedLight.directSpecular*=fjordWeatherDirect;
   reflectedLight.indirectDiffuse*=fjordWeatherDiffuse;
  `);
  shader.uniforms.fjordWaves=waves;
  shader.uniforms.fjordClouds=cloudMap;shader.uniforms.fjordCloudReady=cloudReady;
  shader.uniforms.fjordDepth={value:depth};
  shader.uniforms.fjordReflectionVP=reflectionViewProjection;
  shader.uniforms.fjordReflectionInverseVP=reflectionInverseViewProjection;
  shader.uniforms.fjordTerrainReflection=reflectionComposite.terrainUniform;
  shader.uniforms.fjordSeparatedReflection=reflectionComposite.separatedUniform;
  shader.uniforms.fjordReflection={value:reflectionComposite.texture};shader.uniforms.fjordMatrix=projection;
  shader.uniforms.fjordViewerProjection=viewerProjection;
  shader.vertexShader='uniform bool fjordViewerProjection;uniform mat4 fjordMatrix;varying vec4 fjordProjected;varying vec2 fjordUv;varying vec3 fjordWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfjordProjected=fjordViewerProjection?fjordMatrix*vec4(position,1.):vec4(0.,0.,0.,-1.);fjordUv=uv;fjordWorld=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='uniform sampler2D fjordClouds;uniform sampler2D fjordDepth;uniform float fjordCloudReady;uniform sampler2D fjordReflection;varying vec4 fjordProjected;uniform float fjordTime;uniform sampler2D fjordMask;varying vec2 fjordUv;varying vec3 fjordWorld;\n'+shader.fragmentShader;
  shader.fragmentShader=`uniform vec4 fjordWaves[${WATER_WAVE_COUNT}];
   float fjordHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float fjordNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fjordHash(i),fjordHash(i+vec2(1,0)),f.x),mix(fjordHash(i+vec2(0,1)),fjordHash(i+vec2(1,1)),f.x),f.y);}
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nfloat fjordCoverage=texture2D(fjordMask,fjordUv).r;if(fjordCoverage<.001)discard;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.a*=fjordCoverage;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   // Kilometre-scale, elongated wind lanes with warped boundaries. Drift
   // slowly in world space; never attach the pattern to the moving camera.
   vec2 windAxis=mix(vec2(.91,.414),fjordWindDirection,fjordGameplay);
   vec2 windWorld=fjordWorld.xz+mix(vec2(-2.4,1.1),-windAxis*2.6*fjordWindRoughness,fjordGameplay)*fjordTime;
   vec2 windPatch=vec2(dot(windWorld,windAxis)/1800.,dot(windWorld,vec2(-windAxis.y,windAxis.x))/650.);
   vec2 windWarp=vec2(fjordNoise(windPatch*.57+13.),fjordNoise(windPatch*.61-27.))-.5;
   vec2 windDomain=windPatch+windWarp*1.7;
   float windField=.72*fjordNoise(windDomain)+.28*fjordNoise(windDomain*2.17+5.);
   // Nested wind fetch: large sheltered areas contain smaller catspaws.
   // These vary roughness, not wave height or painted surface colour.
   vec2 catspawDomain=windDomain*5.3+windWarp*2.1;
   float catspaws=.65*fjordNoise(catspawDomain)+.35*fjordNoise(catspawDomain*2.13+19.);
   float localWind=mix(windField,.74*windField+.26*catspaws,fjordGameplay);
   float gust=smoothstep(.32,.66,localWind);
   // Broad wind patches vary the reflection width, rather than painting
   // fake bright stripes. Unresolved ripples become statistical roughness.
   float footprint=max(length(dFdx(fjordWorld.xz)),length(dFdy(fjordWorld.xz)));
   vec2 waterSlope=vec2(0.);
   float lostVariance=0.;
   float windStrength=mix(.25,1.68,gust);
   for(int wave=0;wave<${WATER_WAVE_COUNT};wave++){
    vec4 w=fjordWaves[wave];float k=length(w.xy);
    // Smooth world-anchored packets break up long coherent crests. Each band
    // has its own envelope; no screen-space noise or random frame flicker.
    vec2 packetPosition=fjordWorld.xz*.035-w.xy/k*fjordTime*.018;
    float packet=fjordNoise(packetPosition+vec2(float(wave)*17.31,w.w*9.7));
    float phase=dot(fjordWorld.xz,w.xy)-sqrt(9.81*k)*fjordTime+w.w+packet*4.;
    // Pixel footprint in phase space. Transfer unresolved slope energy to
    // roughness rather than letting it alias or simply disappear at altitude.
    float phaseWidth=length(vec2(dFdx(phase),dFdy(phase)));
    float resolved=exp(-1.5*phaseWidth*phaseWidth);
    // Retain a little genuinely resolvable short chop in standard gameplay.
    // Keep the existing roughness statistics/colour grade below unchanged.
    // Phase filtering still rejects subpixel waves: no screen-space grain.
    float normalResolved=resolved*mix(1.,mix(.28,1.,1.-smoothstep(.25,1.2,footprint)),fjordGameplay);
    // At aerial pixel footprints, resolve the slope distribution, not an
    // isolated long wave that survives while the shorter bands disappear.
    resolved*=mix(1.,1.-smoothstep(.25,1.2,footprint),fjordGameplay);
    // Below pixel scale use a stable packet RMS, not undersampled noise in
    // the roughness field. The broad, resolved wind patches still vary it.
    float packetAmplitude=mix(.3,1.3,smoothstep(.15,.85,packet));
    float amplitude=w.z*windStrength*packetAmplitude;
    waterSlope+=w.xy/k*amplitude*cos(phase)*normalResolved;
    lostVariance+=.5*amplitude*amplitude*(1.-resolved*resolved);
   }
   float baseAlpha=mix(mix(.035,.18,gust),mix(.006,mix(.025,.10,gust),fjordWindRoughness),fjordGameplay);
   roughnessFactor=clamp(pow(baseAlpha*baseAlpha+lostVariance,.25),mix(.15,.075,fjordGameplay),.45);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   normal=normalize(mat3(viewMatrix)*normalize(vec3(-waterSlope.x,1.,-waterSlope.y)));
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 waterWorldNormal=inverseTransformDirection(normal,viewMatrix);
   vec3 waterView=normalize(cameraPosition-fjordWorld);
   float waterFresnel=.0204+.9796*pow(1.-max(dot(waterWorldNormal,waterView),0.),5.);
   // Small, irregular wind patches disturb the reflected image without
   // drawing enormous repeating waves on a surface viewed from altitude.
   vec2 drift=fjordWorld.xz*.007+vec2(fjordTime*.003,-fjordTime*.002);
   vec2 reflectionBend=vec2(fjordNoise(drift),fjordNoise(drift*1.73+31.7))-.5;
   // Smaller wind-driven patches disrupt the smooth reflected cloud blobs.
   // Attenuate at subpixel scales to prevent shimmer at panorama distances.
   float patchVisibility=exp(-pow(footprint*.045,2.));
   vec2 fineDrift=fjordWorld.xz*.045+vec2(-fjordTime*.014,fjordTime*.009);
   vec2 fineBend=(vec2(fjordNoise(fineDrift),fjordNoise(fineDrift*1.37+17.))-.5)*patchVisibility;
   // Project surface slopes into camera right/up. World X/Z used directly as
   // UV offsets made ripples lean the wrong way when orbiting the aircraft.
   vec3 slopeView=mat3(viewMatrix)*vec3(waterWorldNormal.x,0.,waterWorldNormal.z);
   vec2 projectedSlope=vec2(slopeView.x,-slopeView.y);
   // At altitude large UV distortions look like melted cloud reflections.
   // Keep a restrained residual bend; resolved slopes own the close ripples.
   vec2 reflectionUv=fjordProjected.xy/fjordProjected.w+mix(waterWorldNormal.xz,projectedSlope,fjordGameplay)*.012+(reflectionBend*.004+fineBend*.003)*mix(.25,1.2,gust)*mix(1.,fjordWindRoughness*.3,fjordGameplay);
   // The same slope distribution drives sun glitter and reflection spread.
   float slopeSpread=roughnessFactor*roughnessFactor;
   // Modest angular spread; large UV kernels painted broad smeared bands
   // over kilometres of water. Mips supply the fine, continuous filtering.
   vec2 blur=mix(vec2(.025,.04),vec2(.006,.009),fjordGameplay)*slopeSpread*mix(.45,1.65,gust);
   // Calm patches retain structure; rough patches spread it. Applying a
   // large minimum mip everywhere turned cloud and coast edges into smudges.
   float reflectionLod=max(0.,mix(mix(2.5,5.5,smoothstep(.15,.45,roughnessFactor)),mix(.4,2.0,smoothstep(.10,.42,roughnessFactor)),fjordGameplay)+fjordReflectionLodBias);
   // Roughness alone is not a valid sampling footprint. At shallow view
   // angles many reflection texels collapse into one screen pixel, producing
   // parallel alias bands unless minification participates in mip selection.
   vec2 reflectionPixels=vec2(textureSize(fjordReflection,0));
   vec2 reflectionDx=dFdx(reflectionUv)*reflectionPixels;
   vec2 reflectionDy=dFdy(reflectionUv)*reflectionPixels;
   float footprintLod=max(0.,.5*log2(max(max(dot(reflectionDx,reflectionDx),dot(reflectionDy,reflectionDy)),1.)));
   reflectionLod=max(reflectionLod,footprintLod*fjordGameplay);
   vec3 reflected=vec3(0.);
   float reflectionWeight=0.;
   // Composite before filtering: terrain and clouds share one rough surface,
   // including occlusion at every tap instead of a single central depth test.
   // A sparse cross produced five displaced mountain silhouettes. A fixed
   // dense disk smooths the edge without temporal noise or duplicate bands.
   for(int tap=0;tap<16;tap++){
    float radius=sqrt((float(tap)+.5)/16.);
    float angle=float(tap)*2.39996323;
    vec2 offset=vec2(cos(angle),sin(angle))*radius*blur;
    float weight=exp(-2.*radius*radius);
    vec2 rawUv=reflectionUv+offset;
    vec2 edgeDistance=min(rawUv,1.-rawUv);
    weight*=smoothstep(0.,.035,min(edgeDistance.x,edgeDistance.y));
    vec2 sampleUv=clamp(rawUv,vec2(.001),vec2(.999));
    // One explicit, continuous footprint for sky AND terrain. Implicit
    // derivative bias and a binary terrain LOD made silhouette boundaries
    // jump between sharp wedges and blurred patches as the camera moved.
    vec3 sampleSky=textureLod(fjordReflection,sampleUv,reflectionLod).rgb;
    reflected+=sampleSky*weight;
    reflectionWeight+=weight;
   }
   reflected/=max(reflectionWeight,.0001);
   // A planar capture contains only a finite field of view. Never stretch
   // its last pixel into pale ribbons: blend to the physical environment
   // reflection as samples approach the capture boundary.
   vec2 captureEdge=min(reflectionUv,1.-reflectionUv);
   float reflectionValid=smoothstep(0.,.06,min(captureEdge.x,captureEdge.y));
   reflectionValid*=step(.0001,fjordProjected.w)*smoothstep(0.,.1,reflectionWeight);
   // Replace environment specular rather than layering another mirror on it.
   // Preserve the direct sun's microfacet highlight, even at grazing angles.
   // Aerial fjord colour grade affects only the water body, not sunlight or
   // reflected sky. This avoids turning silver grazing highlights into ink.
   // Wind-roughened lanes return less dark body colour, while calm patches
   // preserve sharper sky reflections. Do not darken the sun glitter.
   float bodyReturn=mix(.70,.43,gust);
   // Art-directed rough-water reflection: reduce the aerial mirror while
   // retaining grazing-angle sky response and the direct sun highlight.
   float grazing=pow(1.-max(dot(waterWorldNormal,waterView),0.),3.);
   float roughReflection=mix(mix(.64,.36,gust),mix(.75,.30,gust),fjordGameplay);
   float reflectionStrength=mix(roughReflection,1.,grazing);
   reflectionStrength*=mix(1.,mix(.72,1.,grazing),fjordGameplay);
   vec3 waterRadiance=totalDiffuse*bodyReturn*(1.-waterFresnel)+reflectedLight.directSpecular+reflected*waterFresnel*reflectionStrength;
   // Use the SAME water body/direct lighting at capture edges. Falling back
   // to the ungraded PBR output made dark vertical ribbons as the camera moved.
   vec3 waterFallback=totalDiffuse*bodyReturn*(1.-waterFresnel)+reflectedLight.directSpecular+reflectedLight.indirectSpecular*reflectionStrength;
   outgoingLight=mix(mix(outgoingLight,waterFallback,fjordGameplay),waterRadiance,reflectionValid);
   #include <opaque_fragment>`);

 };
 material.customProgramCacheKey=()=> 'molde-fjord-pbr-v24-fine-chop';
 mesh.rotation.x=-Math.PI/2;
 mesh.position.set(((b.east+b.west)/2-SHOWCASE_SITE.lon)*scale,.35,(SHOWCASE_SITE.lat-(b.north+b.south)/2)*111320);
 mesh.isVisible=false;mesh.name='Coastline-masked Moldefjord';
 function prepareView(camera){
  // A viewer-space planar reflection cannot be reprojected onto a cube
  // face. Use the water shader’s environment fallback in auxiliary views.
  viewerProjection.value=!options.mainCamera||camera===options.mainCamera;
  if(!viewerProjection.value)return false;
  if(options.getWeather){
   const weather=options.getWeather(mesh.position);
   const blend=lastWeatherTime===null?1:1-Math.exp(-Math.min(.25,Math.max(0,time.value-lastWeatherTime))/.7);
   lastWeatherTime=time.value;
   weatherDirect.value=Lerp(weatherDirect.value,weather.direct,blend);
   // Scene lights already supply the day/night response. Only redistribute
   // the cloudy sky fill here, avoiding a second daylight multiplier.
   weatherDiffuse.value=Lerp(weatherDiffuse.value,1+.3*weather.overcast,blend);
  }
  return true;
 }
 const bias=Matrix.Scaling(.5,.5,.5).multiply(Matrix.Translation(.5,.5,.5));
 function capture(camera){
  const pos=camera.globalPosition,dir=Vector3.TransformNormal(Vector3.Forward(scene.useRightHandedSystem),camera.getWorldMatrix()).normalize(),sea=mesh.position.y;
  captureCamera.position.set(pos.x,2*sea-pos.y,pos.z);
  dir.y*=-1;
  captureCamera.upVector.set(camera.upVector.x,-camera.upVector.y,camera.upVector.z);
  captureCamera.setTarget(captureCamera.position.add(dir));
  captureCamera.minZ=camera.minZ;captureCamera.maxZ=camera.maxZ;
  const lens=camera.getProjectionMatrix().clone();
  if(options.geometry){lens.m[0]/=1.18;lens.m[5]/=1.18;lens.markAsUpdated();}
  captureCamera.freezeProjectionMatrix(lens);
  captureCamera.getViewMatrix(true).multiplyToRef(lens,reflectionViewProjection.value);
  reflectionViewProjection.value.invertToRef(reflectionInverseViewProjection.value);
  mesh.computeWorldMatrix(true).multiply(reflectionViewProjection.value).multiplyToRef(bias,projection.value);
  const clip=scene.clipPlane;
  reflector.renderList=scene.meshes.filter(m=>m!==mesh&&m.isVisible);
  try{
   scene.clipPlane=new Plane(0,-1,0,sea);
   reflector.render();
  }finally{scene.clipPlane=clip;scene.setTransformMatrix(camera.getViewMatrix(),camera.getProjectionMatrix());}
  const clouds=renderClouds(captureCamera,options.cloudReflectionSize??512);
  cloudMap.value=clouds??reflector;cloudReady.value=clouds?1:0;
  reflectionComposite.render(raster,reflector,depth,clouds);
 }
 const observer=scene.onBeforeRenderObservable.add(()=>{
  if(!mesh.isVisible||!scene.activeCamera)return;
  if(prepareView(scene.activeCamera))capture(scene.activeCamera);
  material.prepare(scene.activeCamera);
 });
 function maskTexture(data,width,height,flipY=false){
  const texture=new RawTexture(data,width,height,Constants.TEXTUREFORMAT_RED,scene,false,flipY,Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
  return texture;
 }
 const bounds=new Vector4((b.west-SHOWCASE_SITE.lon)*scale,(SHOWCASE_SITE.lat-b.north)*111320,width,height);
 const ready=terrainReady.then(async()=>{
  if(disposed)return false;
  let texture;
  if(options.geometry){
   // Gameplay geometry already defines each lake/ocean footprint. Never
   // project the geographically specific Molde mask onto another location.
   texture=maskTexture(new Uint8Array([255]),1,1);
   mask.value=texture;loaded=true;return true;
  }
  try{
   // PNG rows run north to south. TextureLoader's flipY puts north at v=1,
   // matching both the plane UVs and the terrain exclusion coordinates.
   const source=new Image();source.src='/scenery/molde/water-mask.png';await source.decode();
   // Single-channel upload: the 8K mask costs 64 MiB, not 256 MiB RGBA.
   const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0);
   const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data,red=new Uint8Array(canvas.width*canvas.height);
   for(let i=0;i<red.length;i++)red[i]=rgba[i*4];
   texture=maskTexture(red,canvas.width,canvas.height,true);
   excludeTerrainWater({image:{data:red,width:canvas.width,height:canvas.height},flipY:true},bounds);
   canvas.width=canvas.height=1;
  }catch(error){
   console.warn('Local coastline mask unavailable; using elevation fallback',error);
   const size=2048;
   const data=featherFjordMask(createFjordMask(heightAt,size),size);
   texture=maskTexture(data,size,size);
   excludeTerrainWater({image:{data,width:size,height:size},flipY:false},bounds);

  }
  if(disposed){texture.dispose();return false;}
  mask.value=texture;
  loaded=true;return true;
 }).catch(error=>{console.warn('Molde water mask unavailable; keeping aerial imagery',error);return false;});
 return {ready,mesh,prepareView,setTime(seconds){time.value=seconds;},setWind(knots,degrees){
  windRoughness.value=Math.sqrt(Clamp(Number.isFinite(knots)?knots:7,0,15)/15);
  const toward=Math.PI/180*((Number.isFinite(degrees)?degrees:260)+180);
  windDirection.value.set(Math.sin(toward),-Math.cos(toward));
  createWaterSpectrum(knots,degrees).forEach((w,i)=>waves.value[i].set(w.x,w.z,w.slope,w.phase));
 },update(seconds,visible){time.value=seconds;mesh.isVisible=loaded&&visible;},dispose(){
  disposed=true;scene.onBeforeRenderObservable.remove(observer);captureCamera.dispose();
  if(!options.raster)raster.dispose();
  mesh.dispose();reflectionComposite.dispose();depth?.dispose();reflector.dispose();material.dispose();mask.value?.dispose();
 }};
}
