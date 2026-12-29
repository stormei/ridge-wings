import {m76} from '../../scenery/bjorli/field-features.js';
// Reuse the field's linear grass, gravel and soil scans at different scales.
// Explicit gradients keep the oblique mip choice stable inside the local mask.
export const fieldSurface=`
  let nearbyField=max(fieldBand*landingSide,verge)*allow*
   (1.-smoothstep(140.,430.,dist))*(1.-smoothstep(.25,1.15,footprint))*uniforms.forestSun.w;
  if(nearbyField>.001){
   let rotation=mat2x2f(.6,.8,-.8,.6);
   let st=rotation*uv*.37;
   let gx=rotation*dx*.37;
   let gy=rotation*dy*.37;
   let hay=textureSampleGrad(field_grass,field_grassSampler,st,gx,gy).rgb;
   let tufts=groundNoise(ground*.38)*.64+groundNoise(ground*.107)*.36;
   let sparse=1.-smoothstep(.12,.49,tufts+.09*coarse);
   let edgeDust=1.-smoothstep(.1,2.7,apronMargin+coarse*.65);
   var dry=vec3f(0.);
   ${m76?'if(sparse>0. || edgeDust>0.){':''}
    let groundCover=textureSampleGrad(field_color,field_colorSampler,uv*.77,dx*.77,dy*.77).rgb;
    let stones=textureSampleGrad(field_gravel,field_gravelSampler,uv,dx,dy).rgb;
    dry=mix(groundCover*vec3f(.98,.91,.75),stones*.79,edgeDust);
   ${m76?'}':''}
   let grassTone=clamp(dot(hay,weights)*7.7,.48,1.58);
   let sod=surfaceAlbedo*(.67+.33*grassTone)*mix(vec3f(1.04,.94,.85),vec3f(.84,1.09,.95),tufts);
   let mixSoil=max(sparse*.49,edgeDust*.69);
   surfaceAlbedo=mix(surfaceAlbedo,mix(sod,dry,mixSoil),nearbyField);
   groundHeight+=nearbyField*(grassTone-1.)*.018;
  }
`;

// Preserve the long-range extinction and the sky match. Across the middle
// ridges, shade north-facing terrain with a cooler, diffuse sky component.
export const ridgeDepth=`
 let daylightM74=smoothstep(.01,.38,uniforms.forestSun.y);
 let viewRange=smoothstep(1100.,4800.,fogDepth)*(1.-smoothstep(12500.,32000.,fogDepth));
 let facingM74=dot(normalW,uniforms.forestSun.xyz);
 let shadeM74=1.-smoothstep(-.13,.53,facingM74);
 let layerM74=daylightM74*viewRange*uniforms.runwaySize.w;
 let coolM74=vec3f(.83,.94,1.09);
 let warmM74=vec3f(1.055,1.027,.981);
 landRGB*=mix(vec3f(1.),mix(warmM74,coolM74,shadeM74),layerM74);
`;
