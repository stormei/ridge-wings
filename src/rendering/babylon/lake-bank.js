// Sample the water shader's signed distance on the dry side too. No
// alpha cutout here: the vector lake mesh owns the actual waterline.
export const lakeBankWGSL=`
 var lakeDamp=0.;
 let shoreCoord=(ground-uniforms.shoreBox.xy)*uniforms.shoreBox.z;
 let shoreEdge=.5-max(abs(shoreCoord.x-.5),abs(shoreCoord.y-.5));
 let shoreRange=length(fragmentInputs.vPositionW.xz-scene.vEyePosition.xz);
 let shoreWeight=uniforms.shoreBox.w*smoothstep(0.,.08,shoreEdge)*(1.-smoothstep(300.,410.,shoreRange));
 let shingleUV=ground*.32+fragmentInputs.vPositionW.y*vec2f(.17,-.23);
 let shingleDx=dpdx(shingleUV);
 let shingleDy=dpdy(shingleUV);
 if(shoreWeight>0. && footprint<6.){
  let bankST=(vec2f(0.,lakeSize.y-1024.)+shoreCoord*1024.)/lakeSize;
  let sampleBank=textureSampleLevel(lakeMask,lakeMaskSampler,bankST,0.).rg;
  let dry=(128.-sampleBank.r*255.)*.5;
  if(dry> -3. && dry<10.){
   let rock=smoothstep(.09,.72,sampleBank.g);
   let pocket=groundNoise(ground*.39);
   let coarse=groundNoise(ground*.084);
   let width=mix(3.6,1.5,rock)*(.48+.52*pocket+.65*coarse);
   let fringe=shoreWeight*(1.-smoothstep(2.,6.,footprint))*smoothstep(-3.,-.3,dry);
   let grit=textureSampleGrad(field_gravel,field_gravelSampler,shingleUV,shingleDx,shingleDy).rgb;
   let wetEdge=mix(1.45,.5,rock)*(.6+.85*pocket)+.34*(grit.g-.25);
   lakeDamp=fringe*(1.-smoothstep(.0,wetEdge,max(0.,dry)));
   let gravel=mix(vec3f(.18,.151,.106),vec3f(.087,.094,.092),rock);
   let moss=smoothstep(.48,.86,coarse)*smoothstep(.6,3.6,dry);
   // Keep photographed shade under trees and avoid a uniform pale rim.
   let shade=clamp(dot(surfaceAlbedo,vec3f(.21,.72,.07))*5.5,.22,1.);
   let mineral=(gravel*.45+grit*.42)*shade*mix(vec3f(1.),vec3f(.53,.68,.35),moss);
   let exposed=fringe*(1.-smoothstep(.18*width,width,dry));
   surfaceAlbedo=mix(surfaceAlbedo,mineral,exposed*(.42+.31*pocket))*(1.-.42*lakeDamp);
  }
 }
`;
