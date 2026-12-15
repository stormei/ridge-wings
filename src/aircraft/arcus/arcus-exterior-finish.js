import {canopyWearGLSL} from '../../rendering/cockpit/canopy-wear.js';

// Runtime-only refinements. Keep source maps, decal alpha, UVs, authored
// normals and geometry. No screen-colour sampling on opaque painted surfaces.
export function finishArcusExterior(material){
 const name=material.name,white=/^Arcus \| polished white gelcoat/.test(name);
 const paint=/^LIVERY \|/.test(name)||/^Arcus \| safety red/.test(name),decal=/^LOD\d decal \| LIVERY_/.test(name);
 const metal=/^Arcus \| (satin stainless|damper chrome|hinge bronze|gear painted alloy)/.test(name);
 if(white||paint||decal){
  if(white)material.color.setRGB(.86,.855,.84);
  material.metalness=0;material.roughness=material.roughnessMap?1:.36;
  material.normalScale?.setScalar(white?.10:.08);
  // A broad dielectric base under a smoother coating, following the MSFS
  // clearcoat workflow. Printed livery lies below the same finish: weakening
  // its environment reflection makes the markings read as matte stickers.
  if(material.isMeshPhysicalMaterial){material.clearcoat=.85;material.clearcoatRoughness=.095;material.ior=1.5;material.specularIntensity=1;}
  material.envMapIntensity=1;material.aoMapIntensity=.8;
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=shader=>{previous.call(material,shader);shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   // Retain restrained authored polish variation without mirror-like dark
   // texels or coarse orange-peel shading on the moulded composite.
   roughnessFactor=clamp(mix(.36,roughnessFactor,.22),.31,.43);`);
   if(decal)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    // Give neutral printed ink more legibility without recolouring the
    // authored red/orange livery or expanding the transparent decal border.
    float arcusInkChroma=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
    float arcusInkLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    float arcusNeutralInk=(1.-smoothstep(.035,.12,arcusInkChroma))*(1.-smoothstep(.18,.6,arcusInkLuma));
    diffuseColor.rgb*=mix(1.,.85,arcusNeutralInk);`);
   if(white||paint||decal)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>', `
    // Use the existing PMREM irradiance to describe sky/ground colour and
    // curvature. Reduce the generic ambient/hemi pedestal instead of dimming
    // all indirect light after integration. Direct sun and baked contact AO
    // retain their normal paths; no extra environment samples are required.
    irradiance*=.35;
    iblIrradiance*=1.15;
    #include <lights_fragment_end>`);};
  material.customProgramCacheKey=()=>`${key}-arcus-gelcoat-v6`;material.userData.arcusExteriorFinish=white?'gelcoat':decal?'livery-decal':'paint';
 }else if(metal){
  const chrome=/damper chrome/.test(name),bronze=/hinge bronze/.test(name),alloy=/painted alloy/.test(name);
  material.metalness=alloy?.35:chrome?.95:bronze?.78:.88;
  material.roughness=material.roughnessMap?1:chrome?.17:alloy?.34:.30;
  material.normalScale?.setScalar(.16);material.envMapIntensity=.95;
  if(material.roughnessMap){const previous=material.onBeforeCompile,key=material.customProgramCacheKey();material.onBeforeCompile=shader=>{previous.call(material,shader);shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor,.24,.42);');};material.customProgramCacheKey=()=>`${key}-arcus-satin-metal-v1`;}
  material.userData.arcusExteriorFinish='hardware';
 }else if(/^Arcus \| black rubber/.test(name)){
  material.metalness=0;material.roughness=.86;material.envMapIntensity=.16;material.userData.arcusExteriorFinish='rubber';
 }else return false;
 material.needsUpdate=true;return true;
}

export function refineArcusExteriorCanopy(material){
 material.roughness=.085;material.envMapIntensity=.92;material.name='Arcus · thin polished acrylic';
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);
  shader.vertexShader='attribute float canopyEdgeDistance;varying float vArcusGlassEdge;varying vec2 vArcusGlassUv;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusGlassUv=uv;vArcusGlassEdge=canopyEdgeDistance;');
  shader.fragmentShader=`varying float vArcusGlassEdge;varying vec2 vArcusGlassUv;
   float arcusGlassHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   ${canopyWearGLSL.replaceAll('hash(','arcusGlassHash(')}\n`+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float arcusGlassWear=polishingMark(vArcusGlassUv,24.,107.,.14)*.35;
   float arcusGlassEdge=1.-smoothstep(.008,.055,vArcusGlassEdge);
   // Marks broaden reflected sun/sky highlights, not glass opacity. Keep
   // the central pane clear and the accepted interior wear strength intact.
   roughnessFactor=clamp(.085+arcusGlassWear*.025+arcusGlassEdge*.035,.085,.13);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
   // A modest grazing-angle filter broadens the needle-like environment/sun
   // streaks on curved acrylic. Preserve Fresnel and the transmitted image.
   float arcusGlassGrazing=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
   roughnessFactor=min(.14,roughnessFactor+.018*arcusGlassGrazing*arcusGlassGrazing);
   #include <lights_physical_fragment>`);
  // Surface-fixed perimeter residue is confined to a few millimetres at the
  // real pane boundary. Central visibility and the sheet Fresnel stay intact.
  shader.fragmentShader=shader.fragmentShader.replace('vec3 transmitted=texture2D(uExteriorScene,sampleUv).rgb;', 'vec3 transmitted=texture2D(uExteriorScene,sampleUv).rgb;\ntransmitted*=mix(vec3(1.),vec3(.94,.945,.95),1.-smoothstep(.001,.009,vArcusGlassEdge));');
 };
 material.customProgramCacheKey=()=>`${key}-arcus-acrylic-polish-v5`;
 return material;
}
