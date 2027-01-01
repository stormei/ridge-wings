import {forestExtent,forestBlend} from '../../scenery/bjorli/bjorli-forest.js';
import {materialExtent} from '../../scenery/bjorli/te3-trial.js';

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

// The branch atlas contains its own dark gaps. Multiple colour grades
// applied to an already occluded branch can eliminate the sky return.
// Compare against a single diffuse response in linear light, before the
// common cloud, ridge and aerial passes. Use the stem, not the moving tip,
// for the same 48 m margin as habitat.js. No new samples or varyings.
export function coniferResponse(close){
 const regional=materialExtent===5000;
 return `
 if(kind<2 && max(abs(input.stand.x),abs(input.stand.y))<${materialExtent}.){
  let siteWeight=1.-smoothstep(${materialExtent-48}.,${materialExtent}.,max(abs(input.stand.x),abs(input.stand.y)));
  // Mix the photograph with the existing spruce or pine palette to
  // retain pigment where a filtered twig includes transparent texels.
  let needlePigment=select(palette[0],palette[1],kind==1);
  let shootPigment=mix(branchColour,needlePigment*(.45+.55*variation),.46);
  // Close meshes separate bark from needles. An impostor's layer
  // encodes the viewing angle instead, so keep its integrated colour.
  let barkM3=${close?'layer<.5':'false'};
  ${regional?`// Preserve twig-scale intensity but share needle colour between
  // photographic shoots, procedural boughs and baked silhouettes.
  // Use the same cool skylight in shadow without whitening the sunlit tips.
  let needleAxis=vec3f(.2126,.7152,.0722);
  let diffuseRatio=dot(shootPigment,needleAxis)/max(.001,dot(needlePigment,needleAxis));
  let chlorophyll=mix(shootPigment,needlePigment*diffuseRatio,.58);
  let flushM6=smoothstep(.54,.96,level)*saturate(direct*cloudLight*slopeLight);
  let needleTint=mix(vec3f(.78,.98,1.13),vec3f(1.03,1.04,.91),flushM6);
  let pigmentM3=select(chlorophyll*needleTint,branchColour,barkM3);`:
  'let pigmentM3=select(shootPigment*vec3f(1.16,1.,.78),branchColour,barkM3);'}
  let wrapM3=.86+.22*n.y;
  let skyM3=skyFill*wrapM3*(.45+.55*ao);
  // Retain the original shadowed beam and bounce, replacing only the
  // sky split. That preserves canopy and terrain visibility at every tier.
  let beamAndBounceM3=irradiance-skyFill*(1.-needleShare);
  let returnM3=pigmentM3*tint*(skyM3+beamAndBounceM3*ao*ao)*daylight;
  // Ease into the reference as the deficit grows. This keeps darker
  // texels darker than their neighbours and leaves highlights intact.
  let lumaM3=vec3f(.2126,.7152,.0722);
  let deficitM3=max(0.,dot(returnM3-rgb,lumaM3));
  let recoveryM3=.88*deficitM3/(deficitM3+.16*dot(returnM3,lumaM3)+.0001);
  ${regional?`// Give opaque sunlit lobes the same spectral response as the
  // shaded needle return. Conserve their existing linear luminance.
  let chromaM6=returnM3/max(.0001,dot(returnM3,lumaM3));
  let needleMix=select(.56*daylight,0.,barkM3);
  let calibrated=mix(rgb,dot(rgb,lumaM3)*chromaM6,needleMix);
  let corrected=mix(calibrated,returnM3,recoveryM3);
  rgb=mix(rgb,corrected,siteWeight${close?'':'*(1.-standWeight)'});`:
  `rgb=mix(rgb,returnM3,siteWeight*recoveryM3${close?'':'*(1.-standWeight)'});`}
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
export function crownLobes(regional){
 return `
 if(kind<5. && vertexInputs.part>1.5){
  let id=vertexInputs.uv.x;
  let key=fract(vec3f(29.41,47.87,71.23)*seed+id*vec3f(.682,.417,.819))-.5;
  let twistLocal=key.x*1.58;
  let c=cos(twistLocal);
  let s=sin(twistLocal);
  radius=mat2x2f(c,s,-s,c)*radius*(1.+.62*key.y);
  ${regional?'lobeNormal=mix(lobeNormal,mat2x2f(c,s,-s,c)*lobeNormal,valleyTree);':''}
  treeHeight+=h*key.z*p.y*(1.-p.y)*.65;
 }`;
}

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

// Warp whorl spacing rather than bending an entire projected stem. A
// low-frequency displacement in atlas space stays attached to each tree
// across azimuths. Let it die away before it resolves to a single pixel.
export const atlasWhorls=`
 if(kind<5 && input.stand.w>4.){
  let whorlSeed=fract(seed*vec2f(31.47,83.39))-.5;
  let rel=(uv-.5)*2.4;
  let window=max(vec2f(0.),vec2f(1.)-rel*rel);
  let relief=window.x*window.y*smoothstep(4.,17.,input.stand.w)*standRegion;
  let flank=rel.x*whorlSeed.y;
  let wave=sin(uv.y*(16.+9.*whorlSeed.x)+seed*37.+flank*4.);
  let fan=select(.065,.102,kind>=2);
  let offset=vec2f(rel.x*(wave*.052+fan*flank),
    .018*wave+.098*whorlSeed.x+.071*flank);
  coord=(base+clamp(coord/stride-base+offset*relief,vec2f(.084),vec2f(.916)))*stride;
 }`;

// The projected mesh spans .82 of each tile. Keep the trunk foot and the
// edge of the tile fixed. Four independent growth controls vary the leader,
// taper, crown start and relative height of the two sides. The same remap
// precedes every view and depth lookup, including during the fan handoff.
export const botanicalOutline=`
 if(kind<5 && input.stand.w>2.){
  let whorlSeed=fract(seed*vec4f(31.47,53.83,83.39,17.23))*2.-1.;
  let p=clamp((uv-.5)*2.4390244,vec2f(-1.),vec2f(1.));
  let heightBand=1.-p.y*p.y;
  let shoulder=1.-p.x*p.x;
  let leader=smoothstep(-.76,.99,p.y);
  let lean=leader*whorlSeed.x*select(.068,.093,kind>=2);
  let taper=shoulder*p.x*whorlSeed.y*(.045+.125*p.y);
  let lift=.058*whorlSeed.z+.132*p.x*whorlSeed.w;
  let warp=vec2f(lean+taper,lift*heightBand)*shoulder;
  let shapeUV=uv+warp*smoothstep(2.,11.,input.stand.w);
  coord=(base+clamp(shapeUV,vec2f(.084),vec2f(.916)))*stride;
 }`;

// Beer–Lambert approximation for a sun ray entering the sampled shoot.
// The twig coverage comes from the existing branch, clump or crown map.
// Optical depths are artistic, in stops, and represent unresolved layering.
// The transmitted lobe consumes part of the same incident beam as diffuse
// reflection. Both are attenuated by ridge, cloud and canopy downstream.
export function branchOptics(close){
 return `
      let leafWeight=select(0.,standRegion,kind<5${close?' && layer>.5':''});
      let cosineBranch=dot(n,uniforms.sunlight);
      let phaseBranch=max(0.,dot(-normalize(input.viewRay),uniforms.sunlight));
      let forwardBranch=phaseBranch*phaseBranch*phaseBranch;
      let shoulderBranch=max(0.,cosineBranch*.87+.13);
      let shootDepth=${close?'input.lighting.w':`(.11+.29*(1.-saturate(input.shade.x)))*twigMass*
        (1.-.78*shoulderBranch)*smoothstep(2.,11.,input.stand.w)`};
      let woodyDepth=select(2.14,1.52,kind>=2);
      let incidentBranch=exp2(-woodyDepth*shootDepth*(.62+.64*twigMass));
      let thinBranch=1.-.76*twigMass;
      let transmittance=thinBranch*select(select(.28,.34,kind==1),.58,kind>=2);
      let throughBranch=transmittance*(1.-.5*shoulderBranch)*(.17+.52*max(0.,-cosineBranch)+.31*forwardBranch);
      let direct=mix(shoulderBranch${close?'*(1.-.82*input.lighting.w)':''},
        shoulderBranch*incidentBranch*(1.-.25*transmittance),leafWeight);
      let back=mix(.15*forwardBranch*(1.-direct),incidentBranch*throughBranch,leafWeight);`;
}
