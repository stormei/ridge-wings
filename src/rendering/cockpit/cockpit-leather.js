// Procedural fine-grain leather: no downloaded assets or additional draws.
export const cockpitLeatherEnabled={value:1};
export function applyDashboardLeather(model,{color=[.034,.033,.031]}={}){
 model.traverse(mesh=>{
  if(!mesh.isMesh||!/^panel\.?[12]$/i.test(mesh.name))return;
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(!material?.isMeshStandardMaterial||material.userData.dashboardLeather)return;
   material.userData.dashboardLeather=true;
   const previous=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previous(shader);shader.uniforms.uDashboardLeather=cockpitLeatherEnabled;
    shader.vertexShader='varying vec3 vLeatherLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLeatherLocal=position;');
    shader.fragmentShader=`uniform float uDashboardLeather;varying vec3 vLeatherLocal;
     float leatherHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
     float leatherGrain(vec3 p){
      vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(leatherHash(i),leatherHash(i+vec3(1,0,0)),f.x),mix(leatherHash(i+vec3(0,1,0)),leatherHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(leatherHash(i+vec3(0,0,1)),leatherHash(i+vec3(1,0,1)),f.x),mix(leatherHash(i+vec3(0,1,1)),leatherHash(i+vec3(1,1,1)),f.x),f.y),f.z);
     }
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     float leatherResolved=1.-smoothstep(.0015,.004,max(length(dFdx(vLeatherLocal)),length(dFdy(vLeatherLocal))));
     float leatherPores=leatherGrain(vLeatherLocal*430.);
     float leatherRelief=smoothstep(.24,.66,leatherPores);
     float leatherMix=uDashboardLeather;
     // Neutral charcoal dyed leather, rather than green-grey plastic.
     // Low-amplitude albedo variation lets lighting describe the grain.
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${color.join(',')})*mix(.92,1.07,leatherRelief*leatherResolved+.5*(1.-leatherResolved)),leatherMix);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,mix(.64,.8,mix(.5,leatherRelief,leatherResolved)),leatherMix);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec3 leatherDx=dFdx(-vViewPosition),leatherDy=dFdy(-vViewPosition);
     vec3 leatherR1=cross(leatherDy,normal),leatherR2=cross(normal,leatherDx);
     float leatherDet=dot(leatherDx,leatherR1);
     float leatherHeight=leatherRelief*.00009*leatherResolved*leatherMix;
     normal=normalize(abs(leatherDet)*normal-sign(leatherDet)*(dFdx(leatherHeight)*leatherR1+dFdy(leatherHeight)*leatherR2)+normal*1e-12);
    `);
   };
   material.customProgramCacheKey=()=>`${key}-dashboard-leather-v2-${color.join(',')}`;material.needsUpdate=true;
  }
 });
}
