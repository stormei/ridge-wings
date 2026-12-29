import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {ARCUS_FACE_UV,ARCUS_FACE_MASK_U} from './arcus-crew-face.js';

// ASK21's shared clothing atlas: isolate garments in UV space so skin, hands,
// shoes and equipment keep their source pixels. Colours are linear PBR inputs.
export function finishArcusCrewMaterial(material,seat,detail,faceTexture=null){
 const shirt=Color3.FromHexString(seat?'#b0ab9b':'#345c69').toLinearSpace(true),cap=Color3.FromHexString(seat?'#595b57':'#38454d').toLinearSpace(true);
 material.metalness=0;material.roughness=.78;material.envMapIntensity=.48;
 if('clearcoat'in material)material.clearcoat=0;
 if('specularIntensity'in material)material.specularIntensity=.55;
 if('sheen'in material){material.sheen=.16;material.sheenColor.set(0xd7d9d4);material.sheenRoughness=.85;}
 material.onBeforeCompile=shader=>{
  shader.uniforms.uCrewShirt={value:shirt};shader.uniforms.uCrewCap={value:cap};shader.uniforms.uCrewDetail={value:detail};
  if(faceTexture)shader.uniforms.uCrewFace={value:faceTexture};
  if(faceTexture)shader.fragmentShader='uniform sampler2D uCrewFace;\n'+shader.fragmentShader;
  shader.fragmentShader='uniform vec3 uCrewShirt,uCrewCap;uniform sampler2D uCrewDetail;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`vec3 crewBaseColor=diffuseColor.rgb;
   #include <map_fragment>
   vec2 crewUV=vMapUv;
   float crewShirt=step(.273,crewUV.x)*step(crewUV.x,.682)*step(.562,crewUV.y)*step(crewUV.y,.950);
   float crewPants=step(.442,crewUV.x)*step(crewUV.x,.683)*step(.255,crewUV.y)*step(crewUV.y,.555);
   float crewHat=step(.408,crewUV.x)*step(crewUV.y,.252);
   float crewFabric=max(crewShirt,max(crewPants,crewHat));
   // Include the donor's centre-seam duplicates through U=.2082. The former
   // .207 cutoff left a thin strip of the old face down the forehead/nose.
   float crewFace=step(crewUV.x,${ARCUS_FACE_MASK_U})*step(crewUV.y,${ARCUS_FACE_UV[1]});
   ${faceTexture?`// Both seats use the same source face UVs. Only replace the skin
   // island; all clothing, hands, glasses and equipment retain their atlas.
   vec2 crewFaceUV=crewUV/vec2(${ARCUS_FACE_UV.join(',')});
   vec2 crewFaceDx=dFdx(crewFaceUV),crewFaceDy=dFdy(crewFaceUV);
   if(crewFace>.5)diffuseColor.rgb=crewBaseColor*textureGrad(uCrewFace,crewFaceUV,crewFaceDx,crewFaceDy).rgb;`:''}
   float crewHands=step(.212,crewUV.x)*step(crewUV.x,.40)*step(.104,crewUV.y)*step(crewUV.y,.35);
   float crewSkin=max(crewFace,crewHands);
   float crewLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   // Keep the photographed skin identity and facial shading. A small neutral
   // correction avoids the source texture's oversaturated red/orange cast.
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(crewLuma),diffuseColor.rgb,.92)*vec3(1.015,1.0,.985),crewSkin);
   diffuseColor.rgb=mix(diffuseColor.rgb,uCrewShirt*clamp(crewLuma/.055,.16,2.3),crewShirt);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.027,.031)*sqrt(clamp(crewLuma/.012,.18,2.)),crewPants);
   // Replace the source cap emblem with plain woven cloth, not a recoloured logo.
   float crewCapBadge=step(.82,crewUV.x)*step(crewUV.x,.946)*step(.045,crewUV.y)*step(crewUV.y,.182);
   float crewHatShade=mix(clamp(crewLuma/.55,.28,1.6),1.,crewCapBadge);
   diffuseColor.rgb=mix(diffuseColor.rgb,uCrewCap*crewHatShade,crewHat);
   vec2 crewDetailUV=crewUV*mix(16.,6.,crewSkin);
   vec2 crewUVdx=dFdx(crewDetailUV),crewUVdy=dFdy(crewDetailUV);
   float crewResolved=(1.-smoothstep(.45,1.8,max(length(crewUVdx),length(crewUVdy))*128.))*(1.-smoothstep(2.,6.,length(vViewPosition)));
   vec4 crewDetail=vec4(.5);
   if(crewResolved>.001&&max(crewSkin,crewFabric)>.5)crewDetail=textureGrad(uCrewDetail,crewDetailUV,crewUVdx,crewUVdy);
   diffuseColor.rgb*=1.+(crewDetail.a-.5)*mix(.12,.035,crewSkin)*crewResolved*max(crewFabric,crewSkin);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,mix(.88,.82,crewShirt),crewFabric);
   roughnessFactor=mix(roughnessFactor,mix(.65,.48,smoothstep(.05,.35,crewLuma)),crewSkin);
   roughnessFactor=clamp(roughnessFactor+(crewDetail.b-.5)*.20*crewResolved*max(crewSkin,crewFabric),.35,1.);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   // Fine thread relief, surface anchored and filtered below a pixel.
   float crewHeight=mix(crewDetail.r,crewDetail.g,crewSkin)*crewResolved;
   vec3 crewDx=dFdx(-vViewPosition),crewDy=dFdy(-vViewPosition);
   vec3 crewT=cross(crewDy,normal),crewB=cross(normal,crewDx);
   float crewDet=dot(crewDx,crewT);
   // Estimated relief in metres: cloth ~0.1mm, skin ~0.025mm. View-space
   // surface gradients retain scale at oblique angles and during animation.
   vec3 crewGradient=sign(crewDet)*(crewT*dFdx(crewHeight)+crewB*dFdy(crewHeight));
   normal=normalize(max(abs(crewDet),1e-15)*normal-(crewFabric*.0001+crewSkin*.000025)*crewGradient);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
   #ifdef USE_SHEEN
    material.sheenColor*=crewFabric;
   #endif`);
 };
 material.customProgramCacheKey=()=>`arcus-crew-skin-cloth-v4-face-${!!faceTexture}-seat-${seat}`;
 material.needsUpdate=true;
}
