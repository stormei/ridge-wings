import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
export function createVossRgbTexture(name='voss',loader){
 const uniforms={vossRgbEnabled:{value:1},vossRgbReady:{value:0},vossRgbBounds:{value:new Vector4()},vossRgbImage:{value:null}};
 const state={uniforms,manifest:null,error:null};
 const base=`/scenery/voss-rgb-${name}/`;
 state.ready=(async()=>{
  const response=await fetch(base+'manifest.json');if(!response.ok)throw new Error(`RGB sample metadata ${response.status}`);
  state.manifest=await response.json();const b=state.manifest.bounds;uniforms.vossRgbBounds.value.set(b.west,b.north,b.east,b.south);
  const texture=await new Promise((resolve,reject)=>{
   const map=loader.load(base+'texture.png',resolve,reject);
   map.colorSpace='srgb';map.anisotropy=8;
  });
  uniforms.vossRgbImage.value=texture;uniforms.vossRgbReady.value=1;
 })().catch(error=>{state.error=error;console.warn('Point-cloud colour sample unavailable',error);});
 return state;
}
export function addVossRgbTexture(shader,layer){
 Object.assign(shader.uniforms,layer.uniforms);
 shader.fragmentShader=`uniform float vossRgbEnabled,vossRgbReady;uniform vec4 vossRgbBounds;uniform sampler2D vossRgbImage;\n${shader.fragmentShader}`;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float cloudRgbBlend=0.;vec3 cloudRgbColour=vec3(0.);
 if(vossRgbEnabled>.5&&vossRgbReady>.5){
  vec2 cloudRgbUv=(vTerrainWorldPosition.xz-vossRgbBounds.xy)/(vossRgbBounds.zw-vossRgbBounds.xy);
  if(all(greaterThanEqual(cloudRgbUv,vec2(0.)))&&all(lessThanEqual(cloudRgbUv,vec2(1.)))){
   vec4 cloudRgbPixel=texture2D(vossRgbImage,vec2(cloudRgbUv.x,1.-cloudRgbUv.y));cloudRgbColour=cloudRgbPixel.rgb;
   vec2 cloudRgbEdge=min(vTerrainWorldPosition.xz-vossRgbBounds.xy,vossRgbBounds.zw-vTerrainWorldPosition.xz);
   cloudRgbBlend=cloudRgbPixel.a*smoothstep(0.,3.,min(cloudRgbEdge.x,cloudRgbEdge.y));diffuseColor.rgb=mix(diffuseColor.rgb,cloudRgbColour,cloudRgbBlend);
  }
 }
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n totalEmissiveRadiance=mix(totalEmissiveRadiance,cloudRgbColour*.16,cloudRgbBlend);`);
}
