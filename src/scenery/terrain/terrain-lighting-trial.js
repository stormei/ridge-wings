import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {RawTexture2DArray} from '@babylonjs/core/Materials/Textures/rawTexture2DArray.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';

class EmptyCascades extends PixelField {
 create(scene){
  return new RawTexture2DArray(this.image.data,1,1,2,this.format,scene,false,false,
   Constants.TEXTURE_NEAREST_SAMPLINGMODE);
 }
}

// Scene-relative lighting + photographed shadows are not a photometric albedo
// pipeline. Keep cloud contrast restrained without raising global exposure.
export const TERRAIN_CLOUD_SHADOW_STRENGTH=.70;

// Consume Takram 0.7's Beer shadow map: R front distance, G extinction,
// B integrated optical depth. No invented noise shadows or extra render pass.
export function createTerrainLightingTrial(camera){
 const empty=new EmptyCascades(new Uint8Array(8),1,1,Constants.TEXTUREFORMAT_RGBA);
 const uniforms={groundShadowMap:{value:empty},groundShadowMatrix:{value:[Matrix.Identity(),Matrix.Identity()]},groundShadowCount:{value:0},groundShadowReady:{value:0},groundShadowEnabled:{value:1},groundBalanceEnabled:{value:0},groundSun:{value:new Vector3(0,1,0)},groundPlanet:{value:new Vector3()},groundMainCamera:{value:new Vector3()}};
 return {uniforms,sync(data){
  camera.updateWorldMatrix(true,false);
  const m=camera.matrixWorld.elements;
  uniforms.groundMainCamera.value.set(m[12],m[13],m[14]);
  const s=data?.shadow,valid=s?.map&&s.cascadeCount>0&&s.cascadeCount<=2;
  uniforms.groundShadowReady.value=valid?1:0;
  if(!valid)return;
  uniforms.groundShadowMap.value=s.map;uniforms.groundShadowCount.value=s.cascadeCount;
  for(let i=0;i<s.cascadeCount;i++)Matrix.FromArrayToRef(s.matrices[i].m??s.matrices[i].elements,0,uniforms.groundShadowMatrix.value[i]);
  uniforms.groundSun.value.set(data.sun.x,data.sun.y,data.sun.z);uniforms.groundPlanet.value.set(data.radius,data.elevation,s.topHeight);
 },apply(shader){applyTerrainLightingTrial(shader,uniforms);},dispose(){empty.dispose();}};
}

export function applyTerrainLightingTrial(shader,uniforms){
 Object.assign(shader.uniforms,uniforms);
 shader.fragmentShader=`
 precision highp sampler2DArray;
 uniform sampler2DArray groundShadowMap;
 uniform mat4 groundShadowMatrix[2];
 uniform int groundShadowCount;
 uniform float groundShadowReady,groundShadowEnabled,groundBalanceEnabled;
 uniform vec3 groundSun,groundPlanet,groundMainCamera;
 // Camera matching excludes water mirrors and aircraft reflection probes.
 float groundMainPass(){return float(distance(cameraPosition,groundMainCamera)<.1);}
 float groundCloudTransmission(){
  if(groundShadowEnabled<.5||groundShadowReady<.5||groundSun.y<.02||groundMainPass()<.5)return 1.;
  float radius=groundPlanet.x,height=vTerrainWorldPosition.y+groundPlanet.y,top=groundPlanet.z;
  // Stable ray/sphere exit distance, evaluated in metres just like Takram's BSM.
  vec3 p=vec3(vTerrainWorldPosition.x,radius+height,vTerrainWorldPosition.z);
  float b=dot(p,groundSun);
  float c=dot(p.xz,p.xz)+(height-top)*(2.*radius+height+top);
  float distanceToTop=-c/max(1.,b+sqrt(max(0.,b*b-c)));
  if(distanceToTop<=0.)return 1.;
  float transmission=1.;
  // Coarse first, blend the fine cascade over it; fade edges instead of clamping.
  for(int i=1;i>=0;i--){
   if(i>=groundShadowCount)continue;
   vec4 clip=groundShadowMatrix[i]*vec4(vTerrainWorldPosition,1.);
   vec2 uv=clip.xy/clip.w*.5+.5;
   float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
   if(edge<=0.)continue;
   vec2 texel=1./vec2(textureSize(groundShadowMap,0).xy);
   float sum=0.;
   for(int tap=0;tap<4;tap++){
    vec2 offset=vec2(float(tap%2)-.5,float(tap/2)-.5)*texel;
    vec4 s=texture(groundShadowMap,vec3(clamp(uv+offset,texel*.5,1.-texel*.5),float(i)));
    float depth=max(0.,min(s.b,s.g*max(0.,distanceToTop-s.r)));
    sum+=exp(-depth);
   }
   transmission=mix(transmission,sum*.25,smoothstep(0.,.06,edge));
  }
  return mix(1.,transmission,${TERRAIN_CLOUD_SHADOW_STRENGTH.toFixed(2)});
 }
 `+shader.fragmentShader;
 // vTerrainWorldPosition must be declared before the helper functions.
 shader.fragmentShader=shader.fragmentShader.replace('varying vec3 vTerrainWorldPosition;','');
 shader.fragmentShader='varying vec3 vTerrainWorldPosition;\n'+shader.fragmentShader;
 // The WebGPU pass supplies groundTransmissionWGSL. For the optional
 // GLSL preview scope the attenuation to directional lights in its own pass.
 shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',`
  #define getDirectionalLightInfo(light, directLight) getDirectionalLightInfo(light, directLight); if(dot(directLight.direction,normalize(mat3(viewMatrix)*groundSun))>.999)directLight.color*=groundCloudTransmission()
  #include <lights_fragment_begin>
  #undef getDirectionalLightInfo
  #if defined(RE_IndirectDiffuse)
   irradiance*=mix(1.,.82,groundBalanceEnabled*groundMainPass());
  #endif
  totalEmissiveRadiance*=mix(1.,.35,groundBalanceEnabled*groundMainPass());
 `);
}
