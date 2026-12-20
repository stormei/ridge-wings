// field_normal.xy retains the floor scan. Z contains Poly Haven relative
// luminance and W the Trollveggen detail crop (see the source.txt beside
// cliff-surface.png). Fade the non-periodic image to neutral at its border.
// The half-period second projection fills the transition with another scale.
export const cliffFunctions=`
fn slabScan(uv:vec2f,gx:vec2f,gy:vec2f)->vec2f{
 let phase=fract(uv);
 let margin=min(phase,1.-phase);
 let coverage=smoothstep(.015,.115,min(margin.x,margin.y));
 let stone=textureSampleGrad(field_normal,field_normalSampler,uv,gx,gy).zw-.5;
 return vec2f(stone.x,stone.y*coverage);
}
fn cliffPlanes(p:vec3f,gx:vec3f,gy:vec3f,w:vec3f)->vec2f{
 let eastSlab=slabScan(p.zy,gx.zy,gy.zy);
 let ledgeSlab=slabScan(p.xz,gx.xz,gy.xz);
 let northSlab=slabScan(p.xy,gx.xy,gy.xy);
 return eastSlab*w.x+ledgeSlab*w.y+northSlab*w.z;
}
`;

// Use the smooth terrain normal for projection weights. Triangle normals
// would stamp the DEM triangulation across the joints. World-space warping
// bends the bedding gradually without locking texture phase to the LOD grid.
export const cliffGeology=`
 let geoPoint=fragmentInputs.vPositionW;
 let geoDx=dpdx(geoPoint);
 let geoDy=dpdy(geoPoint);
 let faceFilter=1.-smoothstep(5.,17.,footprint);
 let exposureRock=smoothstep(.18,.55,escarpment);
 // On near-vertical slabs even a few pale overhead pixels stretch into streaks.
 let slab=smoothstep(.5,.83,escarpment)*naturalSurface*uniforms.runwaySize.w*
    (1.-smoothstep(2.45,3.4,fragmentInputs.landClass))*(1.-smoothstep(9500.,19000.,dist));
 let bareFace=max(rockyArea*max(exposureRock,.43*talus*openRock),slab);
 var stoneSample=vec2f(0.);
 var cutting=0.;
 var beddingTone=0.;
 if(bareFace>.0001&&faceFilter>0.){
  let warped=geoPoint.xz+geoPoint.y*vec2f(.35,-.28);
  let fold=groundNoise(warped/320.)-.5;
  let seam=groundNoise(warped/89.+vec2f(3.1,8.4))-.5;
  let offset=vec3f(48.,-41.,66.)*fold+vec3f(-8.,11.,4.)*seam;
  let q=geoPoint+offset;
  let squareN=normalW*normalW;
  let axisWeight=squareN*squareN/max(.0001,dot(squareN,squareN));
  let panel=vec3f(267.,410.,267.);
  let large=cliffPlanes(q/panel,geoDx/panel,geoDy/panel,axisWeight);
  let fine=cliffPlanes((q+geoPoint*.08)/69.+vec3f(.37,.54,.64),geoDx/64.,geoDy/64.,axisWeight);
  let resolve=1.-smoothstep(.85,4.5,footprint);
  stoneSample=(large*vec2f(.65,.82)+fine*vec2f(.87,.62)*resolve)*uniforms.forestSun.w;
  // Sloping beds intersect steeper joint sets. A screen-space width
  // bound removes subpixel cavities as the aircraft gains height.
  let bedCoord=dot(q,vec3f(.23,1.,.32))+.85*chips;
  let jointCoord=dot(q,vec3f(.83,-.25,-.57))+9.*seam;
  let bed=groundNoise(vec2f(bedCoord*.056,dot(q.xz,vec2f(.006,-.009))));
  let joint=groundNoise(vec2f(jointCoord*.042,q.y*.006));
  let fissure=1.-smoothstep(.006,.053+footprint*.009,min(abs(bed-.47),abs(joint-.54)));
  cutting=fissure*(1.-smoothstep(.65,3.7,footprint));
  beddingTone=(bed-.5)*.24+(joint-.5)*.15;
 }
 let stoneShape=stoneSample.y*.64+stoneSample.x*.11+beddingTone*.75-cutting*.12;
 let stoneGrad=sign(det)*(dpdx(stoneShape)*r1+dpdy(stoneShape)*r2);
 let stoneLimit=max(abs(det),1e-9);
 let geomSlope=stoneGrad*(stoneLimit/max(stoneLimit,length(stoneGrad)*2.5));
 if(bareFace>0.){
  let lumaRock=dot(surfaceAlbedo,vec3f(.2126,.7152,.0722));
  // Suppress baked blue-black shadows and aerial stretching while
  // retaining regional tone, snow and vegetated ledges.
  let medianRock=mix(.119,.154,smoothstep(40.,920.,geoPoint.y));
  let baseRock=mix(clamp(lumaRock,.06,.29),medianRock,.32+.37*exposureRock);
  let rockHue=mix(vec3f(1.065,1.012,.94),vec3f(.99,1.,1.035),exposureRock);
  let coarseTone=stoneSample.y*1.34+beddingTone-cutting*.28;
  let scatterChips=stoneSample.x*mix(1.36,.68,exposureRock)+grit*talus;
  let stoneReturn=clamp(1.+coarseTone+scatterChips,.42,1.77);
  surfaceAlbedo=mix(surfaceAlbedo,baseRock*rockHue*stoneReturn,bareFace*faceFilter*.87);
 }
`;
