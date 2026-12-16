import * as THREE from 'three';
// Retain the CC0 aggregate, but normalise its dark diffuse map around a worn,
// light-grey albedo. The club's daylight Cessna photo is the tonal reference.
export function calibrateBjorliPavement(material,{apron=false,wear=null}={}){
 const base=new THREE.Color(apron?0xa8aaa3:0x969a94);
 material.color.set(0xffffff);
 material.userData.sceneryReceiver=true;
 if(wear)material.userData.bjorliPavementWear=wear;
 material.onBeforeCompile=shader=>{
  shader.uniforms.bjorliPavementAlbedo={value:base};
  if(wear){shader.uniforms.bjorliPavementWear={value:wear};shader.fragmentShader='uniform sampler2D bjorliPavementWear;\n'+shader.fragmentShader;}
  shader.fragmentShader='uniform vec3 bjorliPavementAlbedo;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float aggregate=clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/.063,.78,1.22);
   diffuseColor.rgb=bjorliPavementAlbedo*aggregate;
   ${wear?'vec4 pavementWear=texture2D(bjorliPavementWear,vMapUv*vec2(3./70.,3./56.)+vec2(46./70.,-10./56.));diffuseColor.rgb*=mix(.62,1.10,pavementWear.r);':''}`);
  if(wear)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,pavementWear.g,.55);');
 };
 material.customProgramCacheKey=()=>`bjorli-worn-pavement-${apron?'apron':'runway'}-${wear?'wear-v2':'v1'}`;
 return material;
}
