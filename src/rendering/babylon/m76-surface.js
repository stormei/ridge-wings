// Segment endpoints are rounded to metres from the local road mask. Only
// gravel approaches behind the club are included, never the runway links.
export const lanes=[
 [-62,-54,-24,-45],[-24,-45,14,-40],[14,-40,55,-44],
 [-30,-16,-46,-37],[-46,-37,-62,-54],[55,-44,25,-54],[25,-54,2,-43]
];
const laneDistance=lanes.map(([x,z,u,v])=>
 `  roadDistance=min(roadDistance,clubSegment(apronLocal,vec2f(${x}.,${z}.),vec2f(${u-x}.,${v-z}.)));`).join('\n');

export const laneFunction=`
fn clubSegment(p:vec2f,a:vec2f,ab:vec2f)->f32{
 let delta=p-a;
 return length(delta-ab*saturate(dot(delta,ab)/dot(ab,ab)));
}`;

// Reuse existing filtered scans and explicit gradients. Keep this inside
// the club bounds and feather into the orthophoto at both ends.
export const clubSurface=`
 if(dist<720. && abs(apronLocal.x)<68. && abs(apronLocal.y+36.)<25. && footprint<1.8){
  var roadDistance=8.;
${laneDistance}
  let trackFade=(1.-smoothstep(52.,62.,abs(apronLocal.x)))*
    (1.-smoothstep(16.,22.,abs(apronLocal.y+36.)))*
    (1.-smoothstep(310.,720.,dist))*(1.-smoothstep(.5,1.8,footprint))*uniforms.runwaySize.w;
  let border=roadDistance+.58*(groundNoise(ground*1.14)-.5)+coarse*.28;
  let cover=1.-smoothstep(1.36,2.24,border);
  if(cover*trackFade>.001){
   let grain=textureSampleGrad(field_gravel,field_gravelSampler,uv*.81,dx*.81,dy*.81).rgb;
   let tyre=1.-smoothstep(.09,.39,abs(roadDistance-.78+.08*coarse));
   let packed=mix(vec3f(.22,.191,.146),grain*.53,.54)*(.91+.16*coarse+.14*tyre);
   surfaceAlbedo=mix(surfaceAlbedo,packed,cover*trackFade*.86);
   groundHeight+=cover*trackFade*(.024-.012*tyre);
  }
 }
 // A second, finer frequency on the turf, without repeating the same
 // grass swatch on a parallel axis. Retain the existing soil exclusions.
 let nearCover=localField*max(fieldBand*landingSide,verge)*(1.-smoothstep(35.,130.,dist));
 if(nearCover>.001 && footprint<.18){
  let axis=mat2x2f(1.52,1.33,-1.33,1.52);
  let fine=textureSampleGrad(field_grass,field_grassSampler,axis*uv,axis*dx,axis*dy).rgb;
  let leaf=clamp(dot(fine,weights)*5.2-.64,-.33,.41)*nearCover*(1.-smoothstep(.035,.18,footprint));
  surfaceAlbedo*=1.+leaf;
  groundHeight+=.009*leaf;
 }
`;

// Follow existing geology and derivative filtering. Highlight ledge tops,
// with darker seams on the same folded planes as the normal perturbation.
export const ledgeTone=`
 let bed=clamp(.57*strataWave+.29*bands.y-.47*drainage,-.8,.8);
 let weathered=cragWeight*(1.-smoothstep(3200.,8800.,dist));
 surfaceAlbedo*=mix(vec3f(1.),mix(vec3f(.73,.81,.89),vec3f(1.19,1.12,1.035),
   smoothstep(-.54,.43,bed+rubble)),weathered);
 mountainHeight+=weathered*(.57*bed+.35*rubble);
`;
