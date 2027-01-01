// The footprint alpha represents canopy height above the local ground in
// units of 32 m. The small border is wider than the longest up-sun lookup
// so the repeating detail texture cannot wrap a shadow into the window.
export const forestFloorLight=`
 let grove=uniforms.canopyBox;
 let crownUV=(ground-grove.xy)*grove.z;
 let border=.5-max(abs(crownUV.x-.5),abs(crownUV.y-.5));
 let canopyMix=grove.w*naturalSurface*smoothstep(.024,.104,border);
 if(canopyMix>.001){
  let sun=uniforms.forestSun.xyz;
  let coverHere=textureSampleLevel(crownRelief,crownReliefSampler,crownUV,0.).a*32.;
  let occ=smoothstep(.7,9.,coverHere);
  var canopyCast=0.;
  if(dist>110.&&sun.y>.01){
   let ray=sun.xz/max(.34,sun.y)*grove.z;
   let low=textureSampleLevel(crownRelief,crownReliefSampler,crownUV+ray*4.,0.).a*32.;
   let high=textureSampleLevel(crownRelief,crownReliefSampler,crownUV+ray*10.,0.).a*32.;
   let shadow=max(smoothstep(2.,10.,low),smoothstep(7.,16.,high));
   canopyCast=shadow*smoothstep(.01,.28,sun.y)*smoothstep(110.,300.,dist);
  }
  // Damp photographed highlights and dark marks only under a live stand.
  surfaceAlbedo=mix(surfaceAlbedo,vec3f(.046,.061,.031),.34*occ*canopyMix);
  // Use the same physical crown footprint for sky obstruction and the
  // offset solar ray for beam extinction. No cast shadow baked into pigment.
  groundCanopy=canopyMix*vec2f(occ,canopyCast*mix(.52,.72,smoothstep(850.,1380.,dist)));
 }
`;

export const neighbourLight=`
 let grove=uniforms.canopyBox;
 let centreUV=(input.stand.xy-grove.xy)*grove.z;
 let border=.5-max(abs(centreUV.x-.5),abs(centreUV.y-.5));
 var blocked=0.;
 if(border>.024&&grove.w>0.){
  let sun=uniforms.sunlight;
  let ray=sun.xz/max(.34,sun.y);
  let uvSun=(input.treePosition.xz-grove.xy+ray*5.)*grove.z;
  let other=textureSampleLevel(canopyField,canopyFieldSampler,uvSun,0.).a*32.;
  let aboveRoot=max(0.,input.crownHeight*level);
  blocked=smoothstep(aboveRoot+1.,aboveRoot+7.,other)*grove.w*smoothstep(.024,.104,border);
 }
`;
