import {loadAircraftMap} from '../gltf-materials.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {readPoint,smoothRamp} from '../arcus/arcus-geometry.js';
import {FlightStream} from '../flight-geometry.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createArcusFittingDetail} from './arcus-fitting-detail.js';

import {loadArcusExteriorAo} from './arcus-exterior-ao.js';

// One atlas and one seamless microfinish tile for the whole Arcus runtime.
// Coordinates are anchored to the neutral aircraft, independent of livery UVs.
export async function loadArcusSurfaceTextures(loader=loadAircraftMap,{aoEnabled=true,wingLight=null}={}){
 const results=await Promise.allSettled(['surface-contact-finish.png','surface-microfinish.png','fitting-detail.png'].map(name=>loader(`/textures/aircraft/arcus-s/${name}`)));
 if(results.some(r=>r.status==='rejected')){for(const r of results)if(r.status==='fulfilled')r.value.dispose();throw Error('Arcus surface maps failed to load');}
 const [atlas,tile,fittings]=results.map(r=>r.value);
 let ao;try{ao=aoEnabled?await loadArcusExteriorAo(loader):null;}catch(error){for(const t of[atlas,tile,fittings])t.dispose();throw error;}
 return createArcusSurfacePass(atlas,tile,fittings,ao,wingLight);
}
export function createArcusSurfacePass(atlas,tile,fittingTexture=null,exteriorAo=null,wingLight=null){
 const fittings=fittingTexture?createArcusFittingDetail(fittingTexture):null;
 for(const texture of [atlas,tile]){texture.gammaSpace=false;texture.samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;texture.generateMipmaps=true;texture.anisotropy=4;}
 tile.wrapU=tile.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;atlas.wrapU=atlas.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 let disposed=false;
 const point=new Vector3(),normal=new Vector3(),normalMatrix=Matrix.Identity();
 return {atlas,tile,aoStats:exteriorAo?.stats,finishLod:lod=>exteriorAo?.finishLod(lod),
  bindMesh(mesh,lod=0){
   exteriorAo?.bindMesh(mesh,lod);
   fittings?.bindMesh(mesh);
   const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   if(!materials.some(m=>/^Arcus \| polished white gelcoat/.test(m.name)))return;
   const name=`${mesh.name} ${mesh.userData.simulator_node_name??''} ${mesh.parent?.userData.simulator_node_name??''}`;
   const fuselage=/FUSELAGE.*(?:smooth|NURBS)/i.test(name),root=/^WING_[LR]$|^WING_ROOT_FAIRING_[LR]/.test(mesh.name);
   const tape=/WING_SEAM_[LR]_/.test(mesh.name),frame=/CANOPY_FRAME_[LR]/.test(mesh.name);
   const kind=fuselage?1:root?2:tape?3:frame?4:0,p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,data=new Float32Array(p.count*4);
   const upperSkin=wingLight?new Float32Array(p.count):null;
   const wing=/^WING_[LR]$/.test(mesh.name);
   mesh.node.getWorldMatrix().toNormalMatrix(normalMatrix);
   for(let i=0;i<p.count;i++){
    Vector3.TransformCoordinatesToRef(readPoint(p,i,point),mesh.node.getWorldMatrix(),point);Vector3.TransformNormalToRef(readPoint(n,i,normal),normalMatrix,normal).normalize();
    // +Z is forward on the Arcus. The authored airfoil normal curves toward
    // +Z around the nose and away from it on the upper trailing surface.
    if(upperSkin&&wing&&normal.y>0)upperSkin[i]=.01+.99*smoothRamp(normal.z,-.12,.48);
    data.set([point.x,point.y,point.z,kind?kind+normal.y*.1:0],i*4);
   }
   if(upperSkin)mesh.geometry.setAttribute('arcusUpperSkin',new FlightStream(upperSkin,1));
   mesh.geometry.setAttribute('arcusSurfaceData',new FlightStream(data,4));
  },
  apply(material){
   fittings?.apply(material);
   exteriorAo?.apply(material);
   if(!/^Arcus \| polished white gelcoat/.test(material.name))return;
   const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previous.call(material,shader);shader.uniforms.uArcusSurfaceAtlas={value:atlas};shader.uniforms.uArcusMicrofinish={value:tile};
    shader.vertexShader='attribute vec4 arcusSurfaceData;varying vec4 vArcusSurfaceData;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusSurfaceData=arcusSurfaceData;');
    shader.fragmentShader='uniform sampler2D uArcusSurfaceAtlas,uArcusMicrofinish;varying vec4 vArcusSurfaceData;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     // Authored seam tape is an existing part, not a generic painted line.
     float arcusTapeColour=step(2.5,vArcusSurfaceData.w)*(1.-step(3.5,vArcusSurfaceData.w));
     diffuseColor.rgb*=mix(1.,.965,arcusTapeColour);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     vec3 arcusPoint=vArcusSurfaceData.xyz;float arcusKind=vArcusSurfaceData.w;
     float arcusSurfaceWeight=arcusKind>.5&&arcusKind<2.5?1.:0.;
     float arcusTape=step(2.5,arcusKind)*(1.-step(3.5,arcusKind));
     float arcusFramePart=step(3.5,arcusKind);
     vec2 arcusAtlasUv=vec2((arcusPoint.z+4.95)/8.50,(arcusPoint.y+.55)/1.10*.5);
     vec2 arcusMicroUv=arcusPoint.zy/.12;
     if(arcusKind>1.5&&arcusKind<2.5){
      vec2 rootUv=vec2((abs(arcusPoint.x)-.18)/1.42,(arcusPoint.z+.45)/1.55);
      arcusSurfaceWeight*=1.-smoothstep(1.20,1.60,abs(arcusPoint.x));
      arcusSurfaceWeight*=step(0.,rootUv.x)*step(rootUv.x,1.)*step(0.,rootUv.y)*step(rootUv.y,1.);
      arcusAtlasUv=clamp(rootUv,vec2(.004),vec2(.996))*.5+vec2(arcusKind<2.?.5:0.,.5);
      arcusMicroUv=arcusPoint.xz/.12;
     }
     vec4 arcusSurface=vec4(1.,.25,.095,0.);vec3 arcusMicro=vec3(.5);
     // Explicit gradients remain valid at the inboard/outboard branch boundary.
     vec2 arcusAtlasDx=dFdx(arcusAtlasUv),arcusAtlasDy=dFdy(arcusAtlasUv);
     vec2 arcusMicroDx=dFdx(arcusMicroUv),arcusMicroDy=dFdy(arcusMicroUv);
     if(arcusSurfaceWeight>.001){arcusSurface=textureGrad(uArcusSurfaceAtlas,arcusAtlasUv,arcusAtlasDx,arcusAtlasDy);arcusMicro=textureGrad(uArcusMicrofinish,arcusMicroUv,arcusMicroDx,arcusMicroDy).rgb;}
     // Original custom pinstripes share the contact atlas's formerly unused
     // alpha channel. Apply only to mapped fuselage/roots, never to glass or
     // moving parts. No new draw, texture, UV overlay or registration marks.
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.075,.008),arcusSurface.a*arcusSurfaceWeight);
     float arcusMicroFootprint=max(length(dFdx(arcusMicroUv)),length(dFdy(arcusMicroUv)));
     float arcusMicroFade=(1.-smoothstep(2.,8.,length(vViewPosition)))*(1.-smoothstep(.025,.07,arcusMicroFootprint));
     // The contact atlas describes relative polish. Keep a broad base lobe;
     // its independent B channel controls the tighter coating reflection.
     roughnessFactor=mix(roughnessFactor,clamp(.36+(arcusSurface.g-.25)*.45+(arcusMicro.b-.5)*.035,.31,.43),arcusSurfaceWeight*.72);
     roughnessFactor=mix(roughnessFactor,.30,arcusTape);
     roughnessFactor=mix(roughnessFactor,.24,arcusFramePart);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`vec3 arcusUnmappedNormal=normal;
     #include <normal_fragment_maps>
     // Retain subtle source finish at roots, but suppress repeated source-map
     // bands on the broad skins. The stronger seamless microfinish is retained.
     normal=normalize(mix(arcusUnmappedNormal,normal,arcusSurfaceWeight>.5?.7:.3));
     vec3 arcusDx=dFdx(vViewPosition),arcusDy=dFdy(vViewPosition);
     vec3 arcusRx=cross(arcusDy,normal),arcusRy=cross(normal,arcusDx);
     vec3 arcusT=arcusRx*dFdx(arcusMicroUv).x+arcusRy*dFdy(arcusMicroUv).x;
     vec3 arcusB=arcusRx*dFdx(arcusMicroUv).y+arcusRy*dFdy(arcusMicroUv).y;
     float arcusFrame=inversesqrt(max(max(dot(arcusT,arcusT),dot(arcusB,arcusB)),1e-15));
     normal=normalize(normal+arcusSurfaceWeight*arcusMicroFade*1.05*arcusFrame*(arcusT*(arcusMicro.r*2.-1.)+arcusB*(arcusMicro.g*2.-1.)));`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
     #ifdef USE_CLEARCOAT
      // The lacquer has its own normal: the base-layer microfinish otherwise
      // disappears entirely from the clearcoat highlight in Three's pipeline.
      clearcoatNormal=normalize(clearcoatNormal
       +arcusSurfaceWeight*arcusMicroFade*.35*arcusFrame*(arcusT*(arcusMicro.r*2.-1.)+arcusB*(arcusMicro.g*2.-1.)));
     #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
     #ifdef USE_CLEARCOAT
      material.clearcoatRoughness=mix(material.clearcoatRoughness,min(1.,max(.0525,arcusSurface.b)+geometryRoughness),arcusSurfaceWeight);
      material.clearcoatRoughness=mix(material.clearcoatRoughness,max(.14,geometryRoughness),arcusTape);
      material.clearcoat=mix(material.clearcoat,.45,arcusTape);
     #endif`);
    if(wingLight){
     shader.uniforms.uWingLight=wingLight;
     shader.vertexShader='attribute float arcusUpperSkin;varying float vUpperSkin;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvUpperSkin=arcusUpperSkin;');
     shader.fragmentShader='uniform float uWingLight;varying float vUpperSkin;\n'+shader.fragmentShader;
     shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      float wingFinish=uWingLight*smoothstep(0.,.01,vUpperSkin);
      roughnessFactor=mix(roughnessFactor,mix(.40,.26,vUpperSkin),wingFinish);
      #include <lights_physical_fragment>
      material.diffuseContribution*=1.-.085*wingFinish*(1.-vUpperSkin);
     `);
    }
    if(!exteriorAo)shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
     // Short-range contact affects indirect diffuse only. Keep direct sun and
     // polished reflections live, avoiding painted-on shadows or black seams.
     reflectedLight.indirectDiffuse*=mix(1.,max(.55,arcusSurface.r),arcusSurfaceWeight*.5);`);
   };
   material.customProgramCacheKey=()=>`${key}-arcus-baked-surface-v7-${Boolean(wingLight)}`;material.needsUpdate=true;
  },
  dispose(){if(disposed)return;disposed=true;atlas.dispose();tile.dispose();fittingTexture?.dispose();exteriorAo?.dispose();}
 };
}
