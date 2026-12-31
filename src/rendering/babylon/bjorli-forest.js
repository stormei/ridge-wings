import {forestExtent,forestBlend} from '../../scenery/bjorli/bjorli-forest.js';

export const forestMaskAt=point=>
  '(1.-smoothstep('+forestExtent+'.,'+(forestExtent+forestBlend)+'.,max(abs('+point+'.x),abs('+point+'.y))))';

// Bend the whole stem, including the wood. A pine carries an uneven
// umbrella, while mountain birches develop an asymmetric spreading fork.
export const localBranches=`
 if(kind<5.){
  let fork=fract(seed*53.71)-.5;
  let spread=select(.09,select(.18,.31,kind==3.),kind>=1.);
  let limb=dot(p.xz,vec2f(.81,.59));
  let lateral=spread*(.67+.85*fract(seed*12.47));
  radius+=vec2f(fork,.36*branch*p.y*(1.-bark))*p.y*p.y*lateral;
  radius*=1.+lateral*(1.-bark)*(branch*.51+limb*fork);
  treeHeight+=h*lateral*limb*(fork+.26*branch)*(1.-bark);
 }`;

// Linear RGB ratios in the lit scene, before atmospheric scattering.
// Retain local photo luminance, sky colour, cloud and terrain shadow.
// Use the same stem coordinates on branch meshes and distant impostors.
export function localCrowns(close){
 return `
 if(kind<5${close?' && layer>=.5':''}){
  // Continue the same pigments across the western lake and islands.
  // This only affects lighting, leaving the surveyed stand data intact.
  let lakeDistance=length((input.stand.xy-vec2f(9900.,1600.))/vec2f(5900.,3200.));
  let region=max(${forestMaskAt('input.stand.xy')},1.-smoothstep(.85,1.15,lakeDistance));
  let top=smoothstep(.27,.95,level);
  let densityLocal=clamp(input.shade.y,0.,1.);
  let shoulder=clamp(direct*cloudLight*slopeLight*daylight,0.,1.)*top;
  let pine=mix(vec3f(.72,.97,1.21),vec3f(.91,1.03,1.08),shoulder);
  let spruce=mix(vec3f(.72,.88,1.06),vec3f(.85,.96,1.04),shoulder);
  let birch=mix(vec3f(.61,.86,.88),vec3f(.76,.91,.80),shoulder);
  let leaves=select(birch,birch*vec3f(1.06,.98,.97),kind==3);
  let hue=select(select(spruce,pine,kind==1),leaves,kind>=2);
  let depthLocal=(1.-top)*densityLocal;
  let lightLocal=1.-.16*depthLocal+.09*shoulder;
  let foliageRGB=rgb*hue*lightLocal;
  // Roll off pale yellow highlights without flattening the shaded side.
  let energy=dot(foliageRGB,vec3f(.213,.715,.072));
  let rounded=foliageRGB/(1.+max(0.,energy-.085)*1.9);
  rgb=mix(rgb,rounded,region);
 }`;
}

// Blend the precise field mask into the terrain's woodland class beyond
// the airfield survey. Retain the colour scan's fine luminance structure.
export const woodlandFloor=`
 let whiteFloor=min(surfaceAlbedo.r,min(surfaceAlbedo.g,surfaceAlbedo.b));
 let forestClass=plants.x;
 let woodlandMask=mix(forestClass,land.r,coverage);
 let litterWeight=woodlandMask*${forestMaskAt('ground')}*naturalSurface*(1.-rock)*
  (1.-smoothstep(.14,.30,whiteFloor))*(1.-smoothstep(150.,460.,dist))*
  (1.-smoothstep(.25,1.7,footprint))*uniforms.forestSun.w*uniforms.runwaySize.w;
 if(litterWeight>.001){
  let tufts=groundNoise(ground*.63+coarse*.48);
  let cushion=groundNoise(ground*2.8+tufts)*(1.-smoothstep(.09,.32,footprint));
  let moss=smoothstep(.37,.68,.66*tufts+.25*cushion+.19*macroGround+.16*coarse);
  let litter=textureSampleGrad(field_color,field_colorSampler,uv*1.83,dx*1.83,dy*1.83).rgb;
  let flecks=clamp(dot(litter,weights)*5.6,.44,1.65);
  let bed=mix(vec3f(.067,.050,.027),vec3f(.049,.083,.024),moss);
  let mottled=bed*flecks*(.74+.44*tufts+.32*coarse);
  surfaceAlbedo=mix(surfaceAlbedo,mottled,.72*litterWeight);
  groundHeight+=litterWeight*(.043*moss+.011*flecks+.032*tufts);
 }`;

// Each closed branch lobe has a constant whorl ID. Transform it as a
// unit, so the top, sides and underside still meet at their shared rim.
export const crownLobes=`
 if(kind<5. && vertexInputs.part>1.5){
  let id=vertexInputs.uv.x;
  let key=fract(vec3f(29.41,47.87,71.23)*seed+id*vec3f(.682,.417,.819))-.5;
  let twistLocal=key.x*1.58;
  let c=cos(twistLocal);
  let s=sin(twistLocal);
  radius=mat2x2f(c,s,-s,c)*radius*(1.+.62*key.y);
  treeHeight+=h*key.z*p.y*(1.-p.y)*.65;
 }`;

// Keep the atlas stem anchored, vary crown taper and lean. Filter out
// the smaller irregularities as crowns approach pixel size.
export const atlasOutline=`
 if(kind<5){
  let strength=smoothstep(3.,16.,input.stand.w);
  let crownY=smoothstep(.21,.89,uv.y);
  let key=fract(seed*vec3f(13.73,41.23,87.14))-.5;
  let shoulderWidth=(uv.x-.5)*key.x*(crownY-.5)*.62;
  let tipLean=key.y*crownY*.14;
  let lobe=sin(uv.y*19.+seed*37.)*.044*key.z;
  coord.x=(base.x+clamp(uv.x+strength*(shoulderWidth+tipLean+lobe),.084,.916))*stride.x;
 }`;
