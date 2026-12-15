import {arcusInteriorTileGLSL} from './arcus-interior-tile.js';
// One packed, static shared tile: physical-scale brushing, moulded grain or
// textile relief. Retain the source maps, machining, labels and moving pivots.
export function applyArcusHardwareSurface(material,tile,kind){
 const cloth=kind==='cloth',metal=['steel','alloy','bezel'].includes(kind),paint=kind==='paint';
 const role=cloth?0:metal?2:3,scale=cloth?.036:metal?.024:.026;
 const height=cloth?.00011:metal?.000004:paint?.000012:.00004;
 const limits=cloth?'.76,.94':(kind==='rubber'||kind==='bellows')?'.66,.90':kind==='knob'?'.50,.82':paint?'.34,.67':kind==='alloy'?'.26,.54':kind==='steel'?'.18,.42':'.30,.49';
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);shader.uniforms.uArcusHardwareTile={value:tile};
  shader.vertexShader='varying vec3 vArcusHardwareLocal,vArcusHardwareNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusHardwareLocal=position;vArcusHardwareNormal=normal;');
  shader.fragmentShader='uniform sampler2D uArcusHardwareTile;varying vec3 vArcusHardwareLocal,vArcusHardwareNormal;\n'+arcusInteriorTileGLSL+shader.fragmentShader;
  if(cloth&&material.map)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
#ifdef USE_MAP
 // Keep the authored fabric colour/cushion variation; remove the oversized
 // baked weave, then supply millimetre-scale weave from the packed finish.
 vec4 sampledDiffuseColor=texture2DLodEXT(map,vMapUv,6.);
 diffuseColor*=sampledDiffuseColor;
#endif
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 arcusHardwareN=abs(normalize(vArcusHardwareNormal));
   vec2 arcusHardwareUV=(arcusHardwareN.z>max(arcusHardwareN.x,arcusHardwareN.y)?vArcusHardwareLocal.xy:arcusHardwareN.y>arcusHardwareN.x?vArcusHardwareLocal.xz:vArcusHardwareLocal.yz)/${scale.toFixed(3)};
   ${metal?'arcusHardwareUV*=vec2(1.,.18);':''}
   float arcusHardwareResolved=1.-smoothstep(.0005,.003,max(length(dFdx(vArcusHardwareLocal)),length(dFdy(vArcusHardwareLocal))));
   vec4 arcusHardwareGrain=vec4(.5,${metal?'.29':cloth?'.84':'.57'},.5,.5);
   if(arcusHardwareResolved>.001)arcusHardwareGrain=arcusInteriorSample(uArcusHardwareTile,arcusHardwareUV,${role.toFixed(1)});
   diffuseColor.rgb*=1.+(arcusHardwareGrain.b-.5)*${metal?'.08':cloth?'.28':'.17'}*arcusHardwareResolved;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+(arcusHardwareGrain.g-${metal?'.29':cloth?'.84':'.57'})*.75*arcusHardwareResolved,${limits});
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 hardwareDx=dFdx(-vViewPosition),hardwareDy=dFdy(-vViewPosition),hardwareR1=cross(hardwareDy,normal),hardwareR2=cross(normal,hardwareDx);float hardwareDet=dot(hardwareDx,hardwareR1);
   float hardwareHeight=(arcusHardwareGrain.r-.5)*${height.toFixed(7)}*arcusHardwareResolved;
   ${kind==='bellows'?`float bellowsResolved=1.-smoothstep(.001,.003,max(length(dFdx(vArcusHardwareLocal)),length(dFdy(vArcusHardwareLocal))));hardwareHeight+=cos(vArcusHardwareLocal.y*1047.197551)*.00032*bellowsResolved;`:''}
   vec3 hardwareGradient=hardwareR1*dFdx(hardwareHeight)+hardwareR2*dFdy(hardwareHeight);
   normal=normalize(max(abs(hardwareDet),1e-15)*normal-sign(hardwareDet)*hardwareGradient);
  `);
 };
 material.customProgramCacheKey=()=>`${key}-arcus-satin-detail-${kind}-v2`;
}
