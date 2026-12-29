import * as THREE from 'three';
// Retain the CC0 aggregate, but normalise its dark diffuse map around a worn,
// light-grey albedo. The club's daylight Cessna photo is the tonal reference.
export function calibrateBjorliPavement(material,{apron=false,wear=null}={}){
 const base=new THREE.Color(apron?0xa8aaa3:0x969a94);
 const wearUV=apron?'(vMapUv*3.+vec2(46.,-10.))/vec2(79.,59.)':'vMapUv/bjorliRepeat';
 material.color.set(0xffffff);
 material.userData.sceneryReceiver=true;
 material.userData.bjorliApron=apron;
 if(wear)material.userData.bjorliPavementWear=wear;
 material.onBeforeCompile=shader=>{
  shader.uniforms.bjorliPavementAlbedo={value:base};
  if(wear){
   shader.uniforms.bjorliRepeat={value:material.map.repeat};
   shader.uniforms.bjorliPavementWear={value:wear};
   shader.fragmentShader='uniform vec2 bjorliRepeat; uniform sampler2D bjorliPavementWear;\n'+shader.fragmentShader;
  }
  shader.fragmentShader='uniform vec3 bjorliPavementAlbedo;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float aggregate=clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/.063,.78,1.22);
   diffuseColor.rgb=bjorliPavementAlbedo*aggregate;
   ${wear?'vec4 pavementWear=texture2D(bjorliPavementWear,'+wearUV+');diffuseColor.rgb*=mix(.62,1.10,pavementWear.r);':''}`);
  if(wear)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.98,pavementWear.g);');
 };
 material.customProgramCacheKey=()=>`bjorli-worn-pavement-${apron?'apron':'runway'}-${wear?'wear-v2':'v1'}`;
 return material;
}

// One repeating paint strip for the existing line rectangles. Fading towards
// both sides lets the actual aggregate show through missing paint.
export function weatherRunwayPaint(geometry,material){
 const {position}=geometry.attributes,uv=new THREE.BufferAttribute(new Float32Array(position.count*2),2);
 for(let i=0;i<position.count;i++){
  uv.setXY(i,i%4<2?0:1,position.getZ(i)/7+position.getX(i)*.03);
 }
 geometry.setAttribute('uv',uv);
 const w=128,h=1024,pixels=new Uint8Array(w*h*4);
 let seed=832;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let y=0;y<h;y++){
  const fade=.73+.06*Math.sin(y*Math.PI/512)+.035*Math.cos(y*Math.PI/128);
  for(let x=0;x<w;x++){
   const edge=Math.max(0,1-Math.min(x,w-1-x)/12);
   const grain=random(),k=(y*w+x)*4;
   pixels[k]=pixels[k+1]=pixels[k+2]=205+50*grain;
   pixels[k+3]=grain<.055+edge*.44?20:255*(fade-.28*edge)*(.8+.2*random());
  }
 }
 // Flakes come away in small groups, especially near the stripe edges.
 for(let i=0;i<650;i++){
  const cx=random()*w,cy=random()*h,rx=1+random()*5,ry=1+random()*6;
  for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++){
   if(x<0||x>=w||y<0||y>=h)continue;
   if(((x-cx)/rx)**2+((y-cy)/ry)**2<random()+.35)pixels[(y*w+x)*4+3]*=.18;
  }
 }
 const map=new THREE.DataTexture(pixels,w,h);
 map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;map.generateMipmaps=true;
 map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
 material.map=map;material.transparent=true;material.depthWrite=false;material.roughness=.96;
 material.userData.sceneryReceiver=true;
 material.addEventListener('dispose',()=>map.dispose());
}
