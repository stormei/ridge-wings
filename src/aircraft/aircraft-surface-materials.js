import * as THREE from 'three';
import {applyLs8ExteriorFinish} from './aircraft-exterior.js';
import {isOriginalLs8Interior,createOriginalLs8Interior,applyLs8BakedAo} from './flightgear-interior.js';

// Shared by flight and showcase: keep authored material treatment identical.
export function createAircraftSurfaceFactory(context){
 const {AIRCRAFT,renderer,environment,aircraftReflectionTarget,aircraftGelcoatColor,aircraftGelcoatNormal,aircraftGelcoatRoughness,aircraftExteriorAo,aircraftLs8ExteriorAo,aircraftLs8CockpitAo,aircraftLs8InteriorAo,aircraftLs8CockpitRoughness,cockpitFabricNormal,cockpitRubberNormal,cockpitCompositeNormal}=context;
function addAircraftGelcoatShader(material,{occlusionStrength=.1}={}){
 material.onBeforeCompile=shader=>{shader.uniforms.uGelcoatSceneColor={value:environment.foregroundCaptureTexture};shader.uniforms.uGelcoatCaptureOrigin={value:environment.foregroundCaptureOrigin};shader.uniforms.uGelcoatCaptureSize={value:environment.foregroundCaptureSize};shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  varying vec3 vAircraftObjectNormal;
  varying vec3 vAircraftObjectPosition;`).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
  vAircraftObjectNormal=normalize(objectNormal);
  vAircraftObjectPosition=position;`);shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  uniform sampler2D uGelcoatSceneColor;
  uniform vec2 uGelcoatCaptureOrigin;
  uniform float uGelcoatCaptureSize;
  varying vec3 vAircraftObjectNormal;
  varying vec3 vAircraftObjectPosition;`).replace('#include <map_fragment>',`#include <map_fragment>
  float paintLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));float paintChroma=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
  float neutralPaint=smoothstep(.64,.82,paintLuma)*(1.-smoothstep(.045,.16,paintChroma));
  float darkMarking=(1.-smoothstep(.48,.7,paintLuma))*(1.-smoothstep(.08,.22,paintChroma))*smoothstep(.035,.16,paintLuma);
  float redPaint=smoothstep(.035,.16,diffuseColor.r-max(diffuseColor.g,diffuseColor.b))*smoothstep(.08,.32,diffuseColor.r);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.015,1.02,1.008),neutralPaint*.28);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.016,.018),darkMarking*.9);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.024,.003),redPaint*.97);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  float finishVariation=.5+.19*sin(vAircraftObjectPosition.x*4.7+vAircraftObjectPosition.z*2.3)+.13*sin(vAircraftObjectPosition.y*8.1-vAircraftObjectPosition.z*3.9)+.08*sin(vAircraftObjectPosition.x*19.3+vAircraftObjectPosition.y*13.7);
  roughnessFactor*=mix(.78,1.22,clamp(finishVariation,0.,1.));
  roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.47),redPaint*.94);
  roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.56),darkMarking*.88);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  vec2 markingGradient=vec2(dFdx(redPaint),dFdy(redPaint));
  normal=normalize(normal+vec3(markingGradient*.065,0.0));`).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
   material.clearcoatRoughness=clamp(material.clearcoatRoughness*mix(.84,1.16,clamp(finishVariation,0.,1.)),.035,.38);
   material.clearcoat=mix(material.clearcoat,.46,redPaint);
   material.clearcoatRoughness=mix(material.clearcoatRoughness,max(material.clearcoatRoughness,.34),redPaint);
  #endif`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  reflectedLight.directSpecular*=1.0-redPaint*.22-darkMarking*.12;
  reflectedLight.indirectSpecular*=1.0-redPaint*.56-darkMarking*.34;
  #ifdef USE_CLEARCOAT
   clearcoatSpecularDirect*=1.0-redPaint*.24;
   clearcoatSpecularIndirect*=1.0-redPaint*.6;
  #endif`).replace('#include <opaque_fragment>',`float gelcoatFacing=abs(dot(normalize(normal),normalize(vViewPosition)));
  float gelcoatFresnel=pow(1.0-gelcoatFacing,4.2);
  vec2 gelcoatCaptureUv=(gl_FragCoord.xy-uGelcoatCaptureOrigin)/uGelcoatCaptureSize;
  float gelcoatCaptureMask=step(0.0,gelcoatCaptureUv.x)*step(0.0,gelcoatCaptureUv.y)*step(gelcoatCaptureUv.x,1.0)*step(gelcoatCaptureUv.y,1.0);
  vec2 gelcoatBend=normal.xy*mix(.004,.014,gelcoatFresnel);
  vec3 gelcoatScene=pow(texture2D(uGelcoatSceneColor,clamp(gelcoatCaptureUv+gelcoatBend,.002,.998)).rgb,vec3(2.2));
  vec3 gelcoatReflection=mix(vec3(.88,.92,.94),gelcoatScene,.62);
  float gelcoatScreenWeight=gelcoatCaptureMask*neutralPaint*mix(.035,.15,gelcoatFresnel);
  outgoingLight=mix(outgoingLight,gelcoatReflection,gelcoatScreenWeight);
  float lowerSurface=1.0-smoothstep(-.72,.16,normalize(vAircraftObjectNormal).y);
  float undersideVariation=.5+.28*sin(vAircraftObjectPosition.x*.72+vAircraftObjectPosition.z*.33)+.18*sin(vAircraftObjectPosition.z*1.7-vAircraftObjectPosition.x*.21);
  float undersideShade=lowerSurface*mix(.72,1.18,clamp(undersideVariation,0.,1.));
  outgoingLight*=1.0-undersideShade*neutralPaint*${occlusionStrength.toFixed(3)};
  outgoingLight+=vec3(.012,.014,.014)*lowerSurface*neutralPaint*mix(.65,1.0,clamp(undersideVariation,0.,1.));
  outgoingLight+=vec3(.026,.0015,.0003)*redPaint;
  #include <opaque_fragment>`)};
 material.customProgramCacheKey=()=>`aircraft-material-masks-v8-${occlusionStrength}-${material.map?'mapped':'plain'}`;
}
function addPilotMaterialShader(material){
 material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  float pilotLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float pilotChroma=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
  float pilotGreenRatio=diffuseColor.g/max(diffuseColor.r,.01);
  float pilotSkin=smoothstep(.22,.42,pilotGreenRatio)*(1.-smoothstep(.76,.93,pilotGreenRatio))*smoothstep(.035,.11,diffuseColor.r-diffuseColor.b)*(1.-smoothstep(.76,.9,pilotLuma));
  float pilotHelmet=smoothstep(.62,.84,pilotLuma)*(1.-smoothstep(.06,.18,pilotChroma));
  float pilotFabric=clamp(1.-pilotSkin-pilotHelmet,0.,1.);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,.88,pilotFabric*.86);
  roughnessFactor=mix(roughnessFactor,.57,pilotSkin*.9);
  roughnessFactor=mix(roughnessFactor,.39,pilotHelmet*.88);`).replace('#include <normal_fragment_maps>',`vec3 pilotSmoothNormal=normal;
  #include <normal_fragment_maps>
  normal=normalize(mix(pilotSmoothNormal,normal,pilotFabric*.78+pilotSkin*.06+pilotHelmet*.12));`)};
 material.customProgramCacheKey=()=>`pilot-skin-fabric-helmet-v1-${material.map?'mapped':'plain'}`;
}
function addWheelMaterialShader(material){
 material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  float wheelLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float wheelHub=smoothstep(.34,.72,wheelLuma);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(.96,.4,wheelHub);`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
  metalnessFactor=mix(0.,.16,wheelHub);`)};
 material.customProgramCacheKey=()=>`aircraft-wheel-rubber-hub-v1-${material.map?'mapped':'plain'}`;
}
function addCockpitPanelShader(material){
 const previousCompile=material.onBeforeCompile;
 material.onBeforeCompile=shader=>{
  previousCompile?.(shader);
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  varying vec3 vCockpitPanelPosition;`).replace('#include <begin_vertex>',`#include <begin_vertex>
  vCockpitPanelPosition=position;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  varying vec3 vCockpitPanelPosition;`).replace('#include <map_fragment>',`#include <map_fragment>
  // FlightGear's interior atlas paints the anti-glare panel almost absolute
  // black. Preserve its artwork while restoring the diffuse charcoal response
  // that a real textured composite panel retains under skylight.
  // Crossed high-frequency directions avoid the broad vertical bands created
  // by the former world-axis sine pattern. This should read only as fine,
  // irregular moulded-composite grain in a moving highlight.
  float panelGrain=.5+.18*sin(dot(vCockpitPanelPosition,vec3(181.,137.,223.)))*sin(dot(vCockpitPanelPosition,vec3(-149.,211.,97.)))+.08*sin(dot(vCockpitPanelPosition,vec3(317.,-163.,271.)));
  float panelFibre=sin(dot(vCockpitPanelPosition,vec3(401.,283.,-359.)))*sin(dot(vCockpitPanelPosition,vec3(-337.,419.,241.)));
  vec3 panelFloor=vec3(.105,.108,.101);
  diffuseColor.rgb=max(diffuseColor.rgb,panelFloor)*mix(.965,1.035,clamp(panelGrain,0.,1.))*(1.+panelFibre*.012);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=clamp(roughnessFactor*mix(.94,1.06,clamp(panelGrain,0.,1.)),.56,.84);`).replace('#include <aomap_fragment>',`#ifdef USE_AOMAP
  // Suppress shallow, broad atlas darkening while preserving the deepest
  // baked contact values around instrument cut-outs, screws and panel edges.
  float panelAoAmount=pow(max(1.0-texture2D(aoMap,vAoMapUv).r,0.0),1.45);
  float ambientOcclusion=1.0-panelAoAmount*aoMapIntensity;
  reflectedLight.indirectDiffuse*=ambientOcclusion;
  #if defined(USE_CLEARCOAT)
   clearcoatSpecularIndirect*=ambientOcclusion;
  #endif
  #if defined(USE_SHEEN)
   sheenSpecularIndirect*=ambientOcclusion;
  #endif
  #if defined(USE_ENVMAP) && defined(STANDARD)
   float dotNV=saturate(dot(geometryNormal,geometryViewDir));
   reflectedLight.indirectSpecular*=computeSpecularOcclusion(dotNV,ambientOcclusion,material.roughness);
  #endif
 #endif`);
 };
 material.customProgramCacheKey=()=>`ls8-cockpit-panel-v6-${material.map?'mapped':'plain'}`;
}
function addCockpitSoftFinishShader(material,finish='fabric',variant='seat'){
 const previousCompile=material.onBeforeCompile,baseKey=material.customProgramCacheKey?.bind(material),isFabric=finish==='fabric',isArmrest=variant==='armrest';
 const shadow=isFabric?(isArmrest?'vec3(.105,.125,.125)':'vec3(.075,.095,.102)'):'vec3(.052,.06,.061)',highlight=isFabric?(isArmrest?'vec3(.31,.335,.325)':'vec3(.245,.285,.285)'):'vec3(.19,.205,.20)',blend=isFabric?'.88':'.84';
 material.onBeforeCompile=shader=>{
  previousCompile?.(shader);
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  varying vec3 vCockpitSoftPosition;`).replace('#include <begin_vertex>',`#include <begin_vertex>
  vCockpitSoftPosition=position;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  varying vec3 vCockpitSoftPosition;`).replace('#include <map_fragment>',`#include <map_fragment>
  float softFinishLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float softFinishResponse=smoothstep(.018,.46,softFinishLuma);
  vec3 softFinishColor=mix(${shadow},${highlight},softFinishResponse);
  float softNap=.5+.24*sin(dot(vCockpitSoftPosition,vec3(37.,53.,29.)))*sin(dot(vCockpitSoftPosition,vec3(-61.,31.,47.)))+.1*sin(dot(vCockpitSoftPosition,vec3(113.,-79.,43.)));
  softFinishColor*=mix(${isFabric?'.93':'.97'},${isFabric?'1.065':'1.025'},clamp(softNap,0.,1.));
  diffuseColor.rgb=mix(diffuseColor.rgb,softFinishColor,${blend});`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=clamp(max(roughnessFactor,${isFabric?'.88':'.84'})+${isFabric?'(softNap-.5)*.075':'0.'},${isFabric?'.84':'.84'},${isFabric?'.98':'.94'});`);
 };
 material.customProgramCacheKey=()=>`${baseKey?.()??'cockpit'}-soft-${finish}-${variant}-v3`;
}
function createAircraftSurfaceMaterial(source,meshName,geometry){
 if(AIRCRAFT.name==='LS8'&&isOriginalLs8Interior(source,meshName))return applyLs8BakedAo(createOriginalLs8Interior(source,meshName,{compositeNormal:cockpitCompositeNormal}),meshName,geometry,{panel:aircraftLs8CockpitAo,interior:aircraftLs8InteriorAo});
 let material;
 if(source?.isMeshPhysicalMaterial)material=source.clone();
 else if(source?.isMeshStandardMaterial){material=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(material,source)}
 else material=source?.clone?.()??new THREE.MeshPhysicalMaterial({color:aircraftGelcoatColor});
 material.side=THREE.DoubleSide;material.transparent=false;material.opacity=1;material.depthWrite=true;material.alphaTest=0;material.toneMapped=true;
 if('envMapIntensity'in material)material.envMapIntensity=1.08;if('metalness'in material)material.metalness=0;
 const color=material.color,max=color?Math.max(color.r,color.g,color.b):0,min=color?Math.min(color.r,color.g,color.b):0,luma=color?color.r*.2126+color.g*.7152+color.b*.0722:0,identity=`${meshName} ${material.name}`;
 const partLooksPainted=/(fuselage|wing|aileron|elevator|rudder|airbrake|speedbrake|stabili[sz]er|tail|body|cowling)/i.test(meshName),isWhitePaint=color&&luma>.6&&max-min<.2||partLooksPainted&&color&&luma>.48&&max-min<.18;
 const isWheel=/(wheel|tire|tyre)/i.test(identity),isFabric=/(seat|cushion|backrest|headrest|belt|armrest)/i.test(identity),isRubber=/(stick|grip|handle|knob|ptt|releasecable)/i.test(identity),isLever=/(gear\.lever|speedbrake\.lever|airbrake\.lever|trim|airvent|ventilation|pedal)/i.test(identity),isHardware=/(screw|bolt|hinge|axis|latch)/i.test(identity),isPanel=/(panel|gauge|radio|instrument)/i.test(identity),isComposite=/(intparts|interior|cockpit|nose\.int|canopy\.frame\.int|placard)/i.test(identity),isCanopyFrame=/canopy\.frame/i.test(meshName),isInnerCanopyFrame=/canopy\.frame\.int/i.test(meshName),isCanopySurround=isCanopyFrame||/nose\.int/i.test(meshName),isStructuralInterior=/(armrest_cushion|backrest|battery\.switch|button(?:\.|$)|canopy\.frame\.int|gear\.lever|headrest|interior2?|nose\.int|pushbuttons|seatcushion|speedbrake\.lever|stick_stick_mesh|trim\.lever|ventilation_lever)/i.test(meshName),isCockpitPart=isFabric||isRubber||isLever||isHardware||isPanel||isComposite||isCanopyFrame||/pilot/i.test(identity);
 const isControlSurface=/(aileron|elevator|rudder|airbrake|speedbrake)/i.test(identity);
 if(isCockpitPart){
  // Discard the coarse imported vertex normals on the two panel shells. Their
  // broad vertical facets were more visible than the underlying topology;
  // rebuilding from the indexed surface restores continuous interpolation.
  if(isPanel&&geometry?.getAttribute('position')){geometry.deleteAttribute('normal');geometry.computeVertexNormals();geometry.normalizeNormals()}
  if(color){if(isPanel){material.map=null;material.emissiveMap=null;color.set(0x747870)}else if(isCanopySurround){material.map=null;material.emissiveMap=null;color.set(0xd6d8d1)}else if(isFabric){color.multiplyScalar(.9);color.lerp(new THREE.Color(0x505c5c),.3)}else if(isRubber)color.set(0x202526);else if(isHardware)color.lerp(new THREE.Color(0x929a9a),.46);else if(isLever)color.lerp(new THREE.Color(0xd5d9d6),.1);else{color.multiplyScalar(.88);color.lerp(new THREE.Color(0xaaa69c),.22)}}
  if('roughness'in material)material.roughness=isFabric?.89:isRubber?.9:isPanel?.69:isCanopySurround?.62:isHardware?.3:isLever?.48:.84;
  if('metalness'in material)material.metalness=isHardware?.58:isLever?.16:isPanel?.018:0;
  if('envMapIntensity'in material)material.envMapIntensity=isFabric?.13:isRubber?.11:isPanel?.22:isCanopySurround?.38:isHardware?.86:isLever?.52:.2;
  if(material.normalScale){if(isFabric){material.normalMap=cockpitFabricNormal;material.normalScale.setScalar(.82)}else if(isRubber){material.normalMap=cockpitRubberNormal;material.normalScale.setScalar(.48)}else if(isPanel||isComposite){material.normalMap=cockpitCompositeNormal;material.normalScale.setScalar(isPanel?.18:.12)}}
  if((isHardware||isLever)&&'envMap'in material)material.envMap=aircraftReflectionTarget.texture;
  if('clearcoat'in material){material.clearcoat=isLever?.16:isCanopySurround?.18:isPanel?.04:0;material.clearcoatRoughness=isLever?.36:isCanopySurround?.48:.62}
  if('specularIntensity'in material)material.specularIntensity=isFabric?.16:isRubber?.22:isPanel?.28:isCanopySurround?.44:isHardware?.82:isLever?.56:.26;
  if(material.emissive){material.emissive.set(0x000000);material.emissiveIntensity=0}
  // The cockpit atlas is baked into a dedicated, non-overlapping UV1 set.
  // Keep the panel strength controlled so AO adds bezel/cutout depth without
  // returning the broad, crushed-black panel that prompted this refinement.
  if(AIRCRAFT.name==='LS8'&&geometry?.getAttribute('uv1')){
   if(isPanel){material.aoMap=aircraftLs8CockpitAo;material.aoMapIntensity=.56}
   else if(isStructuralInterior){material.aoMap=aircraftLs8InteriorAo;material.aoMapIntensity=isInnerCanopyFrame?.42:isFabric?.62:isRubber?.68:isLever?.66:.7}
  }
  if(AIRCRAFT.name==='LS8'&&/interior/i.test(source?.name??'')&&(isPanel||isComposite||isFabric||isRubber||isLever)){material.roughnessMap=aircraftLs8CockpitRoughness}
  if(isPanel)addCockpitPanelShader(material);
  if(isFabric)addCockpitSoftFinishShader(material,'fabric',/armrest/i.test(identity)?'armrest':'seat');
  else if(isRubber)addCockpitSoftFinishShader(material,'rubber','control');
  material.userData.cockpitFinish=isFabric?'woven-fabric':isRubber?'moulded-rubber':isHardware?'metal-hardware':isLever?'painted-control':isPanel?'textured-panel':'composite-interior';
 }
 if(isWheel){if(color)color.multiplyScalar(.72);material.roughness=.86;material.metalness=0;material.envMapIntensity=.32;addWheelMaterialShader(material)}
 if(isWhitePaint&&!isCockpitPart){
  // Sailplanes use a slightly warm white composite gelcoat, not a glowing
  // display white. Retain texture decals while giving the substrate a stable
  // PBR response with a broad highlight and a softer clear-coat reflection.
 color.copy(aircraftGelcoatColor);if(isControlSurface)color.offsetHSL(0,0,-.012);if(AIRCRAFT.type==='sailplane'){material.normalMap=aircraftGelcoatNormal;material.roughnessMap=aircraftGelcoatRoughness;material.envMap=aircraftReflectionTarget.texture}if('roughness'in material)material.roughness=isControlSurface?.78:.72;if(material.normalScale)material.normalScale.setScalar(AIRCRAFT.name==='LS8'?1.18:1.02);if(material.normalMap&&'clearcoatNormalMap'in material){const coatNormal=AIRCRAFT.name==='LS8'?.3:.27;material.clearcoatNormalMap=material.normalMap;material.clearcoatNormalScale.set(coatNormal,coatNormal);material.clearcoatRoughnessMap=aircraftGelcoatRoughness}if('ior'in material)material.ior=1.46;if('clearcoat'in material)material.clearcoat=.96;if('clearcoatRoughness'in material)material.clearcoatRoughness=isControlSurface?.14:.1;if('specularIntensity'in material)material.specularIntensity=.98;if('envMapIntensity'in material)material.envMapIntensity=1.96;if(material.specularColor)material.specularColor.set(0xffffff);
  const exteriorAo=AIRCRAFT.name==='ASK 21'?aircraftExteriorAo:AIRCRAFT.name==='LS8'?aircraftLs8ExteriorAo:null;
  if(exteriorAo&&geometry?.getAttribute('uv1')){material.aoMap=exteriorAo;material.aoMapIntensity=AIRCRAFT.name==='LS8'?(isControlSurface?.68:.84):(isControlSurface?.68:.78)}
  if(material.emissive){material.emissive.set(0xf8faf7);material.emissiveIntensity=.018;material.emissiveMap=null}
  addAircraftGelcoatShader(material,{occlusionStrength:isControlSurface?.255:.215});
  material.userData.aircraftFinish='white-composite-gelcoat';
  if(AIRCRAFT.name==='LS8')applyLs8ExteriorFinish(material,{controlSurface:isControlSurface});
  if(material.map){material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true;}
 }
 material.needsUpdate=true;return material;
}
 return {createSurface:createAircraftSurfaceMaterial,finishPilot:addPilotMaterialShader};
}

export function createAircraftDetailNormals(renderer){
function createPilotFabricNormal(size=128){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const index=(y*size+x)*4,warp=Math.sin(x*Math.PI*.5)*3.6+Math.sin((x+y)*Math.PI*.25)*1.2,weft=Math.sin(y*Math.PI*.5)*3.6-Math.sin((x-y)*Math.PI*.25)*1.2;data[index]=128+Math.round(warp);data[index+1]=128+Math.round(weft);data[index+2]=255;data[index+3]=255}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(18,18);texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.needsUpdate=true;return texture}
const pilotFabricNormal=createPilotFabricNormal();
function createCockpitRubberNormal(size=96){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const index=(y*size+x)*4,grain=((x*37+y*71+x*y*13)%101)/100-.5,fine=((x*89+y*47)%53)/52-.5;data[index]=128+Math.round(grain*7+fine*2);data[index+1]=128+Math.round(fine*6-grain*2);data[index+2]=255;data[index+3]=255}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(12,12);texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.needsUpdate=true;return texture}
function createCockpitCompositeNormal(size=128){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const index=(y*size+x)*4,fibre=Math.sin((x+y)*.42)*1.7+Math.sin((x-y)*.37)*1.25,mould=Math.sin(x*.073+y*.041)*.9;data[index]=128+Math.round(fibre+mould);data[index+1]=128+Math.round(-fibre*.68+mould);data[index+2]=255;data[index+3]=255}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(7,7);texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.needsUpdate=true;return texture}
function createCockpitFabricNormal(size=192){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const index=(y*size+x)*4,warp=Math.sin(x*Math.PI*.5)*8.2+Math.sin((x+y)*Math.PI*.25)*2.5,weft=Math.sin(y*Math.PI*.5)*8.2-Math.sin((x-y)*Math.PI*.25)*2.5,nap=Math.sin(x*.17+y*.11)*1.8+Math.sin(x*.047-y*.073)*1.3;data[index]=128+Math.round(warp+nap);data[index+1]=128+Math.round(weft-nap*.65);data[index+2]=255;data[index+3]=255}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(14,14);texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());texture.needsUpdate=true;return texture}
const cockpitRubberNormal=createCockpitRubberNormal(),cockpitCompositeNormal=createCockpitCompositeNormal(),cockpitFabricNormal=createCockpitFabricNormal();
 return {pilotFabricNormal,cockpitRubberNormal,cockpitCompositeNormal,cockpitFabricNormal};
}
