// RidgeWings low cumulus. The Takram shell, regional weather, 3D textures
// and Beer integration are shared with the other Babylon cloud profiles.
// All distances are metres. The guide is an envelope, never a density floor.
export function ridgeVolume(tier,lifecycle=false,varied=false,volumes=false){
 return `
 if(water>0.){
  // The advected secondary octave wrinkles the shoulder. Limit deep
  // cuts through the fed core, while allowing gaps in thinner margins.
  let rolling=clamp(${tier?'4.35*(core-.796)+2.4*(core-shape)':'4.2*(shape-.796)'},-1.,1.);
  ${volumes?`// Break up the 99 m parcel grid with an oblique octave of the
  // advected 3D field. Limit erosion at the fed condensation level.
  let curlShape=shapeAt(parcel.zxy*vec3f(3.17,2.36,2.83)+vec3f(431.,217.,739.));
  let support=water*feed*(1.-smoothstep(.32,.65,plumeH));
  let roll=clamp(.84*rolling+(curlShape-.796)*(1.25+2.25*plumeH),-1.+.83*support,1.);`:'let roll=rolling;'}
  let margin=1.-water*feed;
  // Separate the upper lobes without punching through a replenished core.
  let billow=roll*(.26+.24*margin+.18*plumeH${lifecycle?'+.21*growing*plumeH+.18*fading':''});
  // Lift the ragged underside of a detached remnant. Retain a thin
  // translucent mixing zone at the condensation height of a live cap.
  let skirt=saturate(plumeH*(3.1+4.6*feed)+roll*(.48+.52*margin)-.78*margin${lifecycle?'+.24*growing-.64*fading':''});
  let condensed=saturate(water*(.46+.54*feed)+billow);
  ${varied?`// Entrained air eats into the upper shoulders and ragged margins.
  // The underside can open at the sides while the fed centre stays intact.
  let mixing=smoothstep(.05,.74,-roll)*saturate(.78*margin+.67*plumeH);
  let plume=condensed*water*skirt*(.66+.22*roll)*(1.-.94*mixing);`:
  'let plume=condensed*water*skirt*(.66+.22*roll);'}
  // Union with surviving weather without doubling optical density.
  density.y+=plume*(1.-density.y);
 }`;
}

// Interleave depth phases independently of the Bayer pixel pattern.
// Keep the first sample inside the entry step. Later samples stay within
// half a stride of their centre, including shortened steps at shell exits.
export const ridgeSteps=`
  let phaseOffset=fract((jitter-.435)*7.6923077+i*.618034)-.5;
  let spread=.48+.33*saturate(1.25-dist/4800.);
  let distanceM=dist+phaseOffset*spread*stride;`;

// Recycle the broadest solar transmission for diffuse return. Keep some
// sky fill below a shaded core and reduce the hard bright edge at escape=1.
export const ridgeLight=`
  let trapped=escape*(1.-escape);
  let bounce=daylight*(.034*trapped+cellLight*(1.-escape)*(.004+.052*escape));`;
