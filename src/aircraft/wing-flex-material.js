import {Matrix4,Matrix3,Vector2,MeshDepthMaterial,MeshDistanceMaterial,RGBADepthPacking} from 'three';

// GLSL on the existing WebGL renderer. The deformation matches bendAt() and
// the CPU position/normal transforms, including rotated control attachments.
export const WING_FLEX_GLSL=`
uniform mat4 flexToModel,flexToLocal;
uniform mat3 flexNormalToModel,flexNormalToLocal;
uniform vec2 flexTips;
uniform float flexSpan;
vec2 flexBend(float x){
 float t=clamp((abs(x)-.32)/(flexSpan-.32),0.,1.);
 float tip=x<0.?flexTips.x:flexTips.y;
 return vec2(tip*t*t*(3.-t)/2.,sign(x)*tip*(3.*t-1.5*t*t)/(flexSpan-.32));
}
`;

export function bindWingFlexMaterial(mesh,span){
 const original=mesh.material,originalDepth=mesh.customDepthMaterial,originalDistance=mesh.customDistanceMaterial;
 const uniforms={flexToModel:{value:new Matrix4()},flexToLocal:{value:new Matrix4()},flexNormalToModel:{value:new Matrix3()},flexNormalToLocal:{value:new Matrix3()},flexTips:{value:new Vector2()},flexSpan:{value:span}};
 const owned=[];
 function adapt(source){
  const material=source.clone(),compile=source.onBeforeCompile,key=source.customProgramCacheKey();
  material.userData.wingFlex=uniforms;
  material.onBeforeCompile=function(shader,renderer){
   compile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=WING_FLEX_GLSL+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
    vec3 flexRestNormal=flexNormalToModel*objectNormal;
    flexRestNormal.x-=flexBend((flexToModel*vec4(position,1.)).x).y*flexRestNormal.y;
    objectNormal=normalize(flexNormalToLocal*flexRestNormal);
   `).replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 flexPosition=(flexToModel*vec4(transformed,1.)).xyz;
    flexPosition.y+=flexBend(flexPosition.x).x;
    transformed=(flexToLocal*vec4(flexPosition,1.)).xyz;
   `);
  };
  material.customProgramCacheKey=()=>`${key}-webgl-wing-flex-v1`;
  owned.push(material);return material;
 }
 mesh.material=Array.isArray(original)?original.map(adapt):adapt(original);
 if(mesh.isMesh){
  const depth=originalDepth??new MeshDepthMaterial({depthPacking:RGBADepthPacking});
  const distance=originalDistance??new MeshDistanceMaterial();
  mesh.customDepthMaterial=adapt(depth);mesh.customDistanceMaterial=adapt(distance);
  if(!originalDepth)depth.dispose();if(!originalDistance)distance.dispose();
 }
 return {
  update(toModel,toLocal,left,right){
   uniforms.flexToModel.value.copy(toModel);uniforms.flexToLocal.value.copy(toLocal);
   uniforms.flexNormalToModel.value.getNormalMatrix(toModel);uniforms.flexNormalToLocal.value.getNormalMatrix(toLocal);
   uniforms.flexTips.value.set(left,right);
  },
  dispose(){mesh.material=original;mesh.customDepthMaterial=originalDepth;mesh.customDistanceMaterial=originalDistance;for(const material of owned)material.dispose();}
 };
}
