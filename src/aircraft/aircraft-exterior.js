import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {FlightMaterial} from './gltf-materials.js';

// LS8 exterior-only finish. Preserve the authored livery, UVs, AO and geometry.
// Opaque gelcoat reflects the environment; it never samples the background
// screen pixel (which made the white airframe look faintly transparent).
export function applyLs8ExteriorFinish(material,{controlSurface=false}={}){
 const white=Color3.FromHexString('#f8f8f5').toLinearSpace(true);
 Object.assign(material.color,{r:white.r,g:white.g,b:white.b});
 material.metalness=0;
 material.roughness=controlSurface?.34:.3;
 material.normalScale?.set(.14,.14);
 material.clearcoat=.65;
 material.clearcoatRoughness=.15;
 material.clearcoatNormalScale?.set(.055,.055);
 material.ior=1.5;
 material.specularIntensity=.85;
 material.envMapIntensity=1.15;
 // Use the authored bake for junctions; do not paint generic panel lines onto
 // the moulded composite skin. Only indirect light is attenuated by this AO.
 material.aoMapIntensity=controlSurface?.66:.84;
 if(material.emissive)Object.assign(material.emissive,{r:0,g:0,b:0});
 material.emissiveIntensity=0;
 material.emissiveMap=null;
 material.transparent=false;material.opacity=1;material.depthWrite=true;
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float markingLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   float markingChroma=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
   float neutralInk=(1.-smoothstep(.22,.62,markingLuma))*(1.-smoothstep(.045,.14,markingChroma));
   diffuseColor.rgb*=mix(1.,.76,neutralInk);`);
  // Existing polish map is subtle variation, not permission to make the
  // composite mirror-smooth in dark texels. Keep painted markings intact.
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor,${controlSurface?'.27':'.22'},${controlSurface?'.43':'.38'});`);
 };
 material.customProgramCacheKey=()=> `ls8-exterior-gelcoat-v3-${controlSurface}`;
 material.userData.aircraftFinish='ls8-opaque-gelcoat';
 material.needsUpdate=true;return material;
}

export function acrylicSheetReflectance(cosine,ior=1.49){
 const f0=((ior-1)/(ior+1))**2,f=f0+(1-f0)*(1-Math.max(0,Math.min(1,cosine)))**5;
 return 2*f/(1+f);
}

export function createExteriorCanopyMaterial(environmentMap,composite=null,material=new FlightMaterial({surface:'coated'})){
 // Black diffuse removes the opaque-plastic component. Physical
 // lighting still supplies dielectric environment reflection and sun glints.
 Object.assign(material.color,{r:0,g:0,b:0});
 Object.assign(material,{name:'LS8_Exterior_Acrylic',
  metalness:0,roughness:.065,ior:1.49,specularIntensity:1,
  clearcoat:0,envMap:environmentMap,envMapIntensity:1,
  transparent:true,opacity:1,depthWrite:false,depthTest:true,side:0,
  blending:composite?0:1});
 material.onBeforeCompile=shader=>{
  if(composite){
   shader.uniforms.uExteriorScene={value:composite.color};
   shader.uniforms.uExteriorDepth={value:composite.depth};
   shader.uniforms.uExteriorViewport={value:composite.size};
   shader.vertexShader='varying float vExteriorProjectionScale;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvExteriorProjectionScale=projectionMatrix[1][1];');
   shader.fragmentShader=`uniform sampler2D uExteriorScene;
    uniform sampler2D uExteriorDepth;uniform vec2 uExteriorViewport;
    varying float vExteriorProjectionScale;\n`+shader.fragmentShader;
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float acrylicCos=clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.);
   float acrylicF0=pow((1.49-1.)/(1.49+1.),2.);
   float acrylicF=acrylicF0+(1.-acrylicF0)*pow(1.-acrylicCos,5.);
   // Incoherent two-interface thin-sheet approximation, including internal
   // reflections. At normal incidence this reflects ~7.46%, not an opacity floor.
   float sheetF=2.*acrylicF/(1.+acrylicF);
   vec3 sheetSpecular=outgoingLight*(2./(1.+acrylicF));
   ${composite?`
   vec2 screenUv=gl_FragCoord.xy/uExteriorViewport;
   float opaqueDepth=texture2D(uExteriorDepth,screenUv).r;
   if(gl_FragCoord.z>opaqueDepth+0.000002)discard;
   // Parallel 4 mm acrylic produces a small lateral shift, not a lens warp.
   float sinI=sqrt(max(0.,1.-acrylicCos*acrylicCos));
   float sinT=sinI/1.49,cosT=sqrt(max(.001,1.-sinT*sinT));
   float displacement=.004*max(0.,sinI-acrylicCos*sinT/cosT);
   float pixels=min(1.5,displacement*vExteriorProjectionScale*uExteriorViewport.y/(2.*max(.2,vViewPosition.z)));
   vec2 shift=normal.xy/max(length(normal.xy),.001)*pixels/uExteriorViewport;
   vec2 sampleUv=clamp(screenUv+shift,vec2(0.),vec2(1.));
   if(texture2D(uExteriorDepth,sampleUv).r<gl_FragCoord.z)sampleUv=screenUv;
   vec3 transmitted=texture2D(uExteriorScene,sampleUv).rgb;
   gl_FragColor=vec4(transmitted*(1.-sheetF)*vec3(.998,.999,1.)+sheetSpecular,1.);
   `:`
   // Normal alpha blending would attenuate reflection a second time. Divide
   // premultiplied radiance by coverage to retain the physical Fresnel response.
   gl_FragColor=vec4(sheetSpecular/max(sheetF,.001),sheetF);
   `}
  `);
 };
 material.customProgramCacheKey=()=>`ls8-acrylic-sheet-v2-${Boolean(composite)}`;
 material.userData.exteriorAcrylic=true;
 return material;
}
