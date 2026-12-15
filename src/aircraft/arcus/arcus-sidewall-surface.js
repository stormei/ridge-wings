import {arcusInteriorTileGLSL} from './arcus-interior-tile.js';
// Source albedo already contains the charcoal pigment. Avoid multiplying it
// by a second near-black colour; retain real charcoal reflectance in shadow.
export function applyArcusSidewallSurface(material,tile){
 material.color.setRGB(...(material.map?[.28,.29,.30]:[.055,.058,.060]));material.roughness=.82;material.metalness=0;
 material.envMapIntensity=.64;material.aoMapIntensity=.82;material.clearcoat=0;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);shader.uniforms.uArcusLiningTile={value:tile};
  shader.vertexShader='attribute float arcusLiningContact,arcusLiningEdgeDistance;varying float vLiningContact,vLiningEdgeDistance;varying vec3 vArcusLiningPoint,vArcusLiningNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusLiningPoint=position;vArcusLiningNormal=normal;vLiningContact=arcusLiningContact;vLiningEdgeDistance=arcusLiningEdgeDistance;');
  shader.fragmentShader='uniform sampler2D uArcusLiningTile;varying float vLiningContact,vLiningEdgeDistance;varying vec3 vArcusLiningPoint,vArcusLiningNormal;\n'+arcusInteriorTileGLSL+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 liningN=abs(normalize(vArcusLiningNormal));
   vec2 liningUv=(liningN.x>liningN.y&&liningN.x>liningN.z?vArcusLiningPoint.yz:liningN.y>liningN.z?vArcusLiningPoint.xz:vArcusLiningPoint.xy)/.060;
   float liningSide=1.-pow(liningN.y,4.);
   float liningJoinDistance=vArcusLiningPoint.y+.11;
   float liningUpper=smoothstep(-.002,.002,liningJoinDistance)*liningSide;
   float liningJoin=(1.-smoothstep(.001,.0035,abs(liningJoinDistance)))*liningSide*(1.-smoothstep(.002,.006,fwidth(liningJoinDistance)));
   float liningResolved=1.-smoothstep(.001,.006,max(length(dFdx(vArcusLiningPoint)),length(dFdy(vArcusLiningPoint))));
   vec4 liningGrain=vec4(.5,.80,.5,.5);if(liningResolved>.001)liningGrain=arcusInteriorSample(uArcusLiningTile,liningUv,mix(1.,0.,step(.5,liningUpper)));
   // Broad coating variation remains visible at normal seated distance.
   // Formed floor/footwell and flocked side lining have different finishes.
   vec4 liningMacro=arcusInteriorSample(uArcusLiningTile,liningUv*.13+vec2(.23,.61),1.);
   float liningFloor=pow(liningN.y,5.)*(1.-smoothstep(-.22,-.02,vArcusLiningPoint.y));
   float liningEdge=1.-smoothstep(.005,.024,vLiningEdgeDistance);
   float liningProtected=clamp(vLiningContact,0.,1.);
   // Interpreted liner/formed-shell join: separate material response at a
   // seated-view scale, rather than applying the same black grain everywhere.
   diffuseColor.rgb*=mix(vec3(.66,.68,.70),vec3(1.18,1.15,1.10),liningUpper);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.82,.84,.86),liningFloor);
   diffuseColor.rgb*=1.-.17*liningJoin;
   diffuseColor.rgb*=1.+(liningMacro.b-.5)*1.25+(liningGrain.b-.5)*.42*liningResolved;
   diffuseColor.rgb*=1.-.08*liningProtected-.08*liningEdge;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(mix(mix(.52,.84,liningUpper),.57,liningFloor)+(roughnessFactor-.8)*.16+(liningGrain.g-.79)*.8*liningResolved+(liningMacro.b-.5)*.65-.16*liningEdge+.035*liningProtected,.43,.91);
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 liningDpdx=dFdx(-vViewPosition),liningDpdy=dFdy(-vViewPosition);
   vec3 liningR1=cross(liningDpdy,normal),liningR2=cross(normal,liningDpdx);float liningDet=dot(liningDpdx,liningR1);
   float liningHeight=(liningGrain.r-.5)*mix(.000045,.00013,liningUpper)*liningResolved-${material.userData.arcusModeledLining?'.00010':'.00040'}*liningJoin;
   vec3 liningGradient=dFdx(liningHeight)*liningR1+dFdy(liningHeight)*liningR2;
   normal=normalize(max(abs(liningDet),1e-15)*normal-sign(liningDet)*liningGradient);
  `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
   reflectedLight.indirectDiffuse*=1.-.32*clamp(vLiningContact,0.,1.);
   reflectedLight.indirectSpecular*=1.-.22*clamp(vLiningContact,0.,1.);
  `);
 };
 material.customProgramCacheKey=()=>`${key}-arcus-tub-lining-v6-${material.userData.arcusModeledLining?'shell':'flat'}`;
}
