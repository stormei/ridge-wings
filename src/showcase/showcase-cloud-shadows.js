// Lightweight scenic cloud shade shared by the trees and their terrain.
// World coordinates keep the pattern continuous across tile boundaries.
const cloudField=`uniform float showcaseShadeTime;
 float shadeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float shadeNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(shadeHash(i),shadeHash(i+vec2(1,0)),f.x),mix(shadeHash(i+vec2(0,1)),shadeHash(i+vec2(1)),f.x),f.y);}
 float showcaseShade(vec3 world){
  vec2 p=(world.xz+vec2(11.,-5.)*showcaseShadeTime+world.y*vec2(.35,.2))/1500.;
  return smoothstep(.42,.68,.72*shadeNoise(p)+.28*shadeNoise(p*2.13+17.));
 }
`;
export function applyShowcaseCloudShadows(shader,time){
 shader.uniforms.showcaseShadeTime=time;
 shader.vertexShader='varying vec3 showcaseShadeWorld;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshowcaseShadeWorld=(modelMatrix*vec4(position,1.)).xyz;');
 shader.fragmentShader=cloudField+'varying vec3 showcaseShadeWorld;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 float cloudShade=showcaseShade(showcaseShadeWorld);
 reflectedLight.directDiffuse*=1.-.32*cloudShade;
 reflectedLight.directSpecular*=1.-.32*cloudShade;
 `);
}

export function applyShowcaseTreeShade(shader,time,strength){
 shader.uniforms.showcaseShadeTime=time;
 shader.uniforms.showcaseShadeStrength=strength;
 shader.fragmentShader=cloudField+'uniform float showcaseShadeStrength;\n'+shader.fragmentShader.replace(
  'float cloudLight=1.0;',
  'float cloudLight=1.-showcaseShadeStrength*showcaseShade(vTerrainWorldPosition);'
 );
}
