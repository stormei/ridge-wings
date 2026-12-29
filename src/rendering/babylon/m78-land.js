// Parallel cut swaths and paired tyre marks follow parcel orientation.
// Fade each frequency independently before it can alias on approach.
export const pasture=`
 let crop78=meadowCover*land.g*smoothstep(22.,43.,width);
 if(crop78>.001){
  let axis78=select(vec2f(.86,-.51),vec2f(.51,.86),parcel>0.);
  let lane78=dot(ground,axis78)+.34*swath;
  let rows78=cos(lane78*.91)*(1.-smoothstep(.85,2.65,footprint));
  let pair78=abs(abs(fract(lane78/21.)-.5)*21.-.89);
  let track78=(1.-smoothstep(.075,.23+footprint*.38,pair78))*(1.-smoothstep(.12,.63,footprint));
  surfaceAlbedo*=mix(vec3f(1.),mix(vec3f(.81,.96,.86),vec3f(1.23,1.08,.92),drying)
     *(1.+.105*rows78-.32*track78),crop78);
 }`;

export const mountain=`
 // Tilt erosion channels through height, with a broader wavelength than
 // the foreground chips. Only lighten cold, high, sheltered shelves.
 var gully78=0.;
 if(rockyArea>.001){
  let face78=fragmentInputs.vPositionW;
  let cut78=groundNoise(face78.xz*vec2f(.008,.004)+vec2f(.0012,-.0007)*face78.y+fracture*.36);
  gully78=(1.-smoothstep(.015,.15,abs(cut78-.44)))*smoothstep(.02,.28,escarpment);
  let cold78=smoothstep(1020.,1370.,face78.y)*(1.-cliff)*smoothstep(.68,.88,cut78);
  let tint78=mix(vec3f(.81,.86,.94),vec3f(1.16,1.08,.99),cut78);
  surfaceAlbedo*=mix(vec3f(1.),tint78*(1.-.36*gully78),rockyArea);
  surfaceAlbedo=mix(surfaceAlbedo,vec3f(.57,.64,.69),cold78*rockyArea*.68);
 }`;

export const grove=`
 if(kind<5 && foliage>.5){
  let flank78=clamp(dot(n,uniforms.sunlight),0.,1.)*cloudLight*daylight;
  let gap78=smoothstep(.12,.89,input.shade.y)*(1.-tip);
  let needles78=mix(vec3f(.69,.86,.87),vec3f(1.04,1.,.91),tip);
  let leaves78=mix(vec3f(.81,.92,.76),vec3f(1.14,1.08,.83),tip);
  rgb*=mix(vec3f(1.),select(needles78,leaves78,kind>=2),.68*daylight);
  rgb*=1.-gap78*(.31-.16*flank78);
  rgb+=albedo*vec3f(.14,.116,.068)*flank78*tip*(1.-blocked);
 }`;
