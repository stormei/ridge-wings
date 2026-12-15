// Arcus-only finish: preserve source normal/contact/roughness assignments.
// Default instrument panels use filtered satin carbon; the legacy single-gauge
// reference retains powder coat, and padded coaming remains a separate finish.
export function applyArcusPanelSurface(material,{vinylTexture,rim=false,referencePaint=null,instrumentLayout=null}={}){
 const carbon=!rim&&!!referencePaint?.userData.arcusCarbon;
 material.color.setRGB(...(rim?[.052,.046,.039]:[.078,.076,.071]));
 material.metalness=0;material.roughness=material.roughnessMap?1:rim?.68:.7;
 material.normalScale?.setScalar(rim?.16:.16);
 material.aoMapIntensity=rim?.75:.82;material.envMapIntensity=rim?.48:.65;
 material.clearcoat=rim?0:.035;material.clearcoatRoughness=.5;
 material.specularIntensity=rim?.48:.7;
 if(instrumentLayout)material.color.setRGB(.072,.070,.065);
 if(carbon){material.color.setRGB(.015,.0145,.014);material.normalScale?.setScalar(.04);material.roughness=.30;material.clearcoat=.48;material.clearcoatRoughness=.13;material.envMapIntensity=.95;material.specularIntensity=.85;}
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);shader.uniforms.uAskVinyl={value:vinylTexture};
  shader.vertexShader='varying vec3 vArcusPanelLocal,vArcusPanelNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusPanelLocal=position;vArcusPanelNormal=normal;');
  shader.fragmentShader='uniform sampler2D uAskVinyl;varying vec3 vArcusPanelLocal,vArcusPanelNormal;\n'+shader.fragmentShader;
  if(referencePaint){
   shader.uniforms.uAsiPowderPaint={value:referencePaint};shader.uniforms.uAsiPaintToAircraft={value:material.userData.arcusAsiPanelMatrix};
   shader.vertexShader='uniform mat4 uAsiPaintToAircraft;varying vec3 vAsiPaintPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAsiPaintPoint=(uAsiPaintToAircraft*vec4(position,1.)).xyz;');
   shader.fragmentShader='uniform sampler2D uAsiPowderPaint;varying vec3 vAsiPaintPoint;\n'+shader.fragmentShader;
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 arcusSurfaceUv=vArcusPanelLocal.xy/${rim?'.050':'.022'};
   vec2 arcusSurfaceDx=dFdx(arcusSurfaceUv),arcusSurfaceDy=dFdy(arcusSurfaceUv);
   vec4 arcusGrain=${carbon?'vec4(.5)':'textureGrad(uAskVinyl,arcusSurfaceUv,arcusSurfaceDx,arcusSurfaceDy)'};
   ${rim?`float arcusTop=pow(abs(normalize(vArcusPanelNormal).y),4.);
   vec2 arcusTopUv=vArcusPanelLocal.xz/.050;
   arcusGrain=mix(arcusGrain,textureGrad(uAskVinyl,arcusTopUv,dFdx(arcusTopUv),dFdy(arcusTopUv)),arcusTop);
   // Wrapped seam is tied to the tube's cross-section, never to the camera.
   vec3 rimN=normalize(vArcusPanelNormal);
   float rimSeamQ=(rimN.z+.58)/.075;
   float rimSeam=exp(-rimSeamQ*rimSeamQ);
   float rimLip=exp(-pow((abs(rimSeamQ)-1.65)/.65,2.));
   // Folds concentrate where the padded path turns, with asymmetric spacing.
   float rimBend=smoothstep(.22,.72,2.*abs(rimN.x*rimN.y));
   float rimWrapFace=smoothstep(.1,.8,abs(rimN.z));
   float rimAlong=vArcusPanelLocal.x*.83+vArcusPanelLocal.y;
   float rimPhase=rimAlong*440.+sin(rimAlong*91.)*.8;
   float rimFold=pow(.5+.5*sin(rimPhase),12.);
   float rimFoldShoulder=pow(.5+.5*sin(rimPhase+.65),8.);
   float rimFoldMask=rimBend*rimWrapFace; `:''}
   float arcusSurfaceFootprint=max(length(dFdx(vArcusPanelLocal)),length(dFdy(vArcusPanelLocal)));
   float arcusSurfaceResolved=1.-smoothstep(${carbon?'.0009,.0024':rim?'.001,.005':'.0003,.0014'},arcusSurfaceFootprint);
   ${referencePaint?`
    ${instrumentLayout?`vec3 paintGauge=vec3(0.,0.,.04);float paintDistance=1e5;${instrumentLayout.map(g=>`{vec2 q=vAsiPaintPoint.xy-vec2(${g.x.toFixed(6)},${g.y.toFixed(6)});float d=dot(q,q);if(d<paintDistance){paintDistance=d;paintGauge=vec3(${g.x.toFixed(6)},${g.y.toFixed(6)},${g.r.toFixed(6)});}}`).join('')}`:'vec3 paintGauge=vec3(0.,.136,.041);'}
    float asiPaintRadius=length(vAsiPaintPoint.xy-paintGauge.xy);
    ${instrumentLayout?`// Physical aperture: the dial now sits behind the opaque panel plane.
    if(asiPaintRadius<paintGauge.z*.928)discard;`:""}
    float asiPaintWeight=${instrumentLayout?'1.':'1.-smoothstep(.067,.092,asiPaintRadius)'};
    vec2 asiPaintUv=vAsiPaintPoint.xy/${carbon?'.0096':'.024'};
    vec2 asiPaintDx=dFdx(asiPaintUv),asiPaintDy=dFdy(asiPaintUv);
    if(asiPaintWeight>.001)arcusGrain=mix(arcusGrain,textureGrad(uAsiPowderPaint,asiPaintUv,asiPaintDx,asiPaintDy),asiPaintWeight);
    ${instrumentLayout?(carbon?'float paintMacro=0.;':`vec2 paintMacroUv=vAsiPaintPoint.xy/.18+vec2(.37,.61);float paintMacro=textureGrad(uAsiPowderPaint,paintMacroUv,dFdx(paintMacroUv),dFdy(paintMacroUv)).a-.5;`):''}
    vec2 asiMountQ=abs(vAsiPaintPoint.xy-paintGauge.xy)-vec2(paintGauge.z*.88);
    float asiMountRadius=length(asiMountQ);
    float asiMountContact=(1.-smoothstep(.0024,.0040,asiMountRadius))*smoothstep(.0019,.0024,asiMountRadius);
    float asiFootContact=(1.-smoothstep(paintGauge.z*1.085,paintGauge.z*1.085+.0020,asiPaintRadius))*smoothstep(paintGauge.z*1.04,paintGauge.z*1.085,asiPaintRadius);
    float asiHandling=exp(-pow((asiMountRadius-.0036)/.0016,2.))*smoothstep(-.001,.0025,dot(asiMountQ,vec2(.6,.8)));
    float asiProtected=exp(-pow((asiPaintRadius-paintGauge.z*1.14)/.0035,2.));
    diffuseColor.rgb*=1.+asiHandling*.018+asiProtected*.025${instrumentLayout?'+paintMacro*.09':''};
   `:''}
   ${rim?'diffuseColor.rgb*=1.-rimSeam*.09*arcusSurfaceResolved-rimFold*.025*rimFoldMask*arcusSurfaceResolved;':''}
   ${carbon?'diffuseColor.rgb*=mix(1.,.40+1.30*arcusGrain.a,arcusSurfaceResolved);':`diffuseColor.rgb*=1.+(arcusGrain.a-.5)*${referencePaint?'mix(.075,.28,asiPaintWeight)':rim?'.10':'.075'}*arcusSurfaceResolved;`}
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   // Source roughness variation still describes handling and recessed edges.
   ${carbon?'roughnessFactor=clamp(.30+(arcusGrain.b-.5)*.24-asiHandling*.025,.25,.38);':`
   roughnessFactor=clamp(${rim?'.68':'.68'}+(roughnessFactor-.75)*.28+(arcusGrain.b-.8)*.25,${rim?'.61,.80':'.50,.84'});
   ${referencePaint?'roughnessFactor=clamp(roughnessFactor+asiProtected*.025-asiHandling*.065+(arcusGrain.b-.78)*asiPaintWeight*.65,.50,.84);':''}
   ${instrumentLayout?'roughnessFactor=clamp(roughnessFactor+paintMacro*.18,.50,.84);':''}`}
   ${rim?'roughnessFactor=clamp(roughnessFactor+rimSeam*.045*arcusSurfaceResolved-rimLip*.025*arcusSurfaceResolved,.61,.82);':''}
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 arcusPanelDx=dFdx(-vViewPosition),arcusPanelDy=dFdy(-vViewPosition);
   vec3 arcusPanelR1=cross(arcusPanelDy,normal),arcusPanelR2=cross(normal,arcusPanelDx);
   float arcusPanelDet=dot(arcusPanelDx,arcusPanelR1);
   // Height, rather than a fixed XY normal, follows the curved coaming top.
   float arcusRelief=(arcusGrain.${carbon?'r':'a'}-.5)*arcusSurfaceResolved*${carbon?'.000012':referencePaint?'mix(.000025,.000060,asiPaintWeight)':rim?'.00006':'.000025'};
   ${rim?'arcusRelief+=(-rimSeam*.00012+rimLip*.00007+(-rimFold*.00020+rimFoldShoulder*.00008)*rimFoldMask)*arcusSurfaceResolved;':''}
   vec3 arcusPanelGradient=sign(arcusPanelDet)*(arcusPanelR1*dFdx(arcusRelief)+arcusPanelR2*dFdy(arcusRelief));
   normal=normalize(max(abs(arcusPanelDet),1e-15)*normal-arcusPanelGradient);
  `);
  if(referencePaint)shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   // The refreshed atlas supplies fitting contacts; retain only a small sub-texel supplement.
   reflectedLight.indirectDiffuse*=1.-max(asiMountContact*.06,asiFootContact*.05);
   reflectedLight.indirectSpecular*=1.-max(asiMountContact*.04,asiFootContact*.03);
  `);
 };
 material.customProgramCacheKey=()=>`${key}-arcus-${carbon?'resin-carbon-original-v5':rim?'padding-wrap-v3':'powdercoat'}-${instrumentLayout?'instrument-paint-v2-'+material.userData.arcusInstrumentSeat:referencePaint?'asi-paint-v2':'v1'}`;
}
