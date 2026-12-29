import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

import {createCanopyCues} from '../../rendering/cockpit/canopy-cues.js';
import {createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {addCanopyEdgeDistance} from '../../rendering/cockpit/canopy-edge-distance.js';
import {refineArcusExteriorCanopy} from './arcus-exterior-finish.js';

// Reuse the accepted ASK21 acrylic response on the actual Arcus panes, with
// lighter wear. No duplicate shell, new triangles or changes to authored UVs.
export function bindArcusCanopy(model,{mask,reflection,worldToAircraft,transmission,onInterior=()=>{}}){
 const interior=createCanopyCues({roughness:mask,perimeter:mask,skyReflection:reflection,closedShell:false,worldToAircraft,transmission,nativeCanopyUv:true,staticCockpit:true,scratchStrength:.35,dirtStrength:.5,bodyAbsorption:.004,opticalWearDepth:.0000015,panelMaterialFilter:1,thinSheetReflection:true,panelDetailOnly:true});
 // The source's curved ventilation panes have POSITION/NORMAL morph targets.
 // The general ASK21 shader reads static positions; preserve the Arcus morphs
 // in both position and normal evaluation rather than turning sliders rigid.
 interior.vertexShader=`#include <common>
  #include <morphtarget_pars_vertex>
  attribute float canopyEdgeDistance;
  varying float vCanopyEdgeDistance;
  varying vec2 vUv;varying vec3 vEyeOffset,vNormal;
  void main(){
   #include <beginnormal_vertex>
   #include <morphnormal_vertex>
   #include <begin_vertex>
   #include <morphtarget_vertex>
   vUv=uv;vCanopyEdgeDistance=canopyEdgeDistance;
   vec4 eye=modelViewMatrix*vec4(transformed,1.);
   vEyeOffset=transpose(mat3(viewMatrix))*eye.xyz;vNormal=normalize(transpose(mat3(viewMatrix))*normalMatrix*objectNormal);
   gl_Position=projectionMatrix*eye;
  }`;
 const exterior=refineArcusExteriorCanopy(createExteriorCanopyMaterial(reflection,transmission));
 exterior.side=Mesh.FRONTSIDE;exterior.forceSinglePass=false;exterior.toneMapped=false;
 const panes=[];
 model.traverse(mesh=>{if(!mesh.isMesh)return;const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(!materials.some(m=>/^Arcus \| canopy acrylic/.test(m.name)))return;
  addCanopyEdgeDistance(mesh.geometry);panes.push({mesh,original:mesh.material});
 });
 const unregister=onInterior(interior);let disposed=false,open=false;
 const api={interior,exterior,panes,
  // The screen-composited sheet must not let far-side triangles overwrite
  // near-side reflections. Closed exterior views need only outward faces.
  // When open, Three renders back then front, preserving underside visibility.
  setOpen(value){const next=!!value;if(next===open)return;open=next;exterior.side=open?Mesh.DOUBLESIDE:Mesh.FRONTSIDE;exterior.needsUpdate=true;},
  setCockpit(enabled){for(const {mesh}of panes)mesh.material=enabled?interior:exterior;},
  dispose(){if(disposed)return;disposed=true;for(const {mesh,original}of panes)mesh.material=original;unregister?.();interior.dispose();exterior.dispose();}
 };
 api.setCockpit(false);return api;
}
