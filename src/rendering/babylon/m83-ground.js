// Per-flight source variant, like the parent M4 path. No new bindings.
// Mapped row direction comes from cropBed.y. The RGB aerial supplies the
// coarse pigment, scans supply grain and the surveyed profile holds water.
export function landscapeMaterials(params=new URLSearchParams(globalThis.location?.search)){
 return params.get('terrainM83')!=='0';
}

// localStrip.x is the negative of the offline displacement's across axis.
// Use the same 408 m end taper and leave the club crossing clear.
const reliefWGSL=`
   let relief83=clamp(.64*chips-.42*sod-.55*rootHeight,-.68,.68);
`;

export const openSurfaceWGSL=reliefWGSL+`
   let reference83=select(0.,1.-smoothstep(455.,500.,max(abs(pos.x),abs(pos.z))),
       enlbSurface && uniforms.substrateReady>.5);
   let side83=-sign(localStrip.x);
   let along83=localStrip.y;
   let width83=abs(localStrip.x);
   let stripEnd83=min(408.-abs(along83),select(408.,max(252.-along83,along83-402.),side83<0.));
   let verge83=plantBed.x*smoothstep(0.,21.,stripEnd83)*smoothstep(9.,10.8,width83)*
     (1.-smoothstep(36.,42.,width83));
   let gravel83=reference83*verge83*(1.-smoothstep(.65,2.25,abs(width83-12.75+.72*relief83)));
`;

// After the close PBR resolve, retain swath and channel structure as their
// individual stones, blades and scanned pores filter away. Work in linear
// reflectance. Keep the high-frequency scan contrast in the mixed pigment.
// Outside the surveyed square use the terrain mesh's land classes and
// actual photographic vegetation signal. Never extrapolate mapped ENLB
// rows or carry airfield channel geometry onto a different site.
function resolveLandscape(local){
 return `
   let woody83=${local?'max(reference83*plantBed.y,plants.x)':'plants.x'};
   let uncovered83=grainMask*saturate(1.-useMask.x-useMask.y)*
      (1.-smoothstep(.03,.47,max(roadEdge,riverEdge)))*
      (1.-smoothstep(.03,.36,max(woody83,plants.y)));
   if(uncovered83>.001){
    let mapped83=${local?'reference83':'0.'};
    let field83=${local?'mix(plants.w,cropBed.x,mapped83)':'plants.w'};
    let damp83=${local?'surveyDamp*mapped83':'0.'};
    let fleck83=clamp(.58*sod+.32*fibres+.42*chips-.19*thatch,-.42,.48);
    let hollows83=saturate(damp83-.36*clamp(form.x,-1.,1.)-.32*relief83);
    let parcel83=field83*uncovered83*(1.-rockFace);
    if(parcel83>.001){
     // The source mask encodes alternating 10–15 m agricultural passes.
     // Wind-dried ridges over cooler sheltered stems, with a loose fringe
     // of cuttings which breaks up the straight mapped return.
     let swath83=clamp(sod+.54*rootHeight+.43*thatch-.28*chips,-1.,1.);
     // Leave a broken, uncut margin at wet toes and parcel boundaries.
     // Vary the width of the return with growth at two spatial scales.
     ${local?`
     let headland83=smoothstep(.38,.92,field83)*(1.-smoothstep(.01,.22,max(roadEdge,riverEdge)))*
       (1.-.82*smoothstep(.06,.64,damp83));
     let growth83=plantBed.z-.5+.46*fleck83;
     let cut83=mapped83*headland83*clamp(.66+.78*growth83,.23,.87);
     let lay83=mix(swath83,clamp(cropBed.y*5.2+.37*growth83,-1.,1.),cut83);`:`
     let cut83=0.;
     let lay83=swath83;`}
     let turn83=cut83*(1.-smoothstep(.06,.46,abs(lay83-.12+.31*fleck83)))*
       (1.-smoothstep(.26,.94,footprint));
     let straw83=smoothstep(-.44,.74,.43*lay83+.56*thatch+.69*fleck83+
       .48*(1.-smoothstep(.001,.026,warmth))+.41*turn83-.70*hollows83);
     let strawTint83=mix(vec3f(.77,1.04,.71),vec3f(1.38,1.09,.79),straw83);
     surfaceAlbedo*=mix(vec3f(1.),strawTint83*
       (1.+.11*lay83+.16*turn83+.32*fleck83-.14*hollows83),parcel83);
     structure+=parcel83*(.036*turn83+.024*lay83+.045*fleck83);
     grainRoughness+=parcel83*(.07*straw83-.12*hollows83);
    }
    let open83=max(plants.z,max(vegetation,rockFace));
    let natural83=max(open83,form.y*smoothstep(.025,.12,value));
    let plain83=uncovered83*(1.-field83)*${local?'mix(natural83,max(plantBed.x,rockFace),mapped83)':'natural83'};
    if(plain83>.001){
     // Broad mats survive the fine turf map's transition to its mean.
     // Derive exposure from the same profile as the mesh instead of
     // treating a dark photographic patch as a depression.
     let mineral83=max(rockFace,(1.-vegetation)*smoothstep(.09,.55,1.-surfaceUp));
     let tuft83=clamp(.58*swardColour.r-.48*swardColour.g+.37*rootHeight,-.5,.5);
     let drift83=${local?'mix(tuft83,plantBed.z-.5,mapped83)':'tuft83'};
     let dryTuft83=smoothstep(-.23,.35,.74*drift83+.41*thatch-.45*sod+
       .36*form.x+.17*(1.-smoothstep(.001,.026,warmth))-.39*hollows83);
     let stone83=max(mineral83,smoothstep(.11,.58,
       relief83+.38*form.x+.51*(1.-surfaceUp)-.16*smoothstep(.001,.026,warmth)));
     let meadow83=mix(vec3f(.84,1.035,.76),vec3f(1.34,1.10,.84),dryTuft83);
     let lithic83=mix(vec3f(.68,.70,.75),vec3f(1.19,1.14,1.05),
       smoothstep(-.24,.21,chips-.12*form.x));
     let hue83=mix(meadow83,lithic83,stone83);
     surfaceAlbedo*=mix(vec3f(1.),hue83*(1.+.29*fleck83-.16*hollows83),plain83);
     grainRoughness+=plain83*(.045*dryTuft83-.13*hollows83-.12*stone83);
     structure+=plain83*(.064*fleck83+.082*stone83+.04*dryTuft83);
    }
    ${local?`
    if(verge83*reference83>.001){
     // Field drainage follows swaleCentre in scenery/terrain/drainage.js.
     // Keep the steep banks ochre and the hollow reed-green. The close
     // stone family follows the same irregular shoulder as the broad pass.
     let depth83=width83-(29.+2.3*sin(.031*along83+side83)+.74*cos(.13*along83)+.26*sin(.37*along83+side83));
     let bank83=abs(depth83+.92*fleck83);
     let waterline83=1.-smoothstep(.47,3.8,bank83);
     let rim83=1.-smoothstep(.42,3.32,abs(bank83-4.35));
     let gutter83=1.-smoothstep(.33,2.45,abs(width83-17.+.67*fleck83));
     let seep83=max(waterline83,.68*gutter83)*verge83*reference83;
     let grass83=mix(vec3f(1.),vec3f(1.28,1.11,.82),rim83*verge83*reference83);
     let reed83=mix(vec3f(.46,.78,.59),vec3f(.88,1.05,.67),
       smoothstep(-.31,.39,fleck83+.37*sod));
     let grit83=mix(vec3f(.105,.094,.078),vec3f(.275,.247,.197),
       smoothstep(-.28,.36,relief83+.24*fibres));
     surfaceAlbedo*=mix(vec3f(1.),mix(grass83,reed83,seep83),uncovered83);
     surfaceAlbedo=mix(surfaceAlbedo,grit83*(1.+.54*fleck83),
       uncovered83*gravel83*(.28+.23*smoothstep(.045,.19,footprint)));
     grainRoughness-=uncovered83*(.22*seep83+.12*gravel83);
     structure+=uncovered83*(.035*gravel83*chips+.052*seep83*sod);
    }`:''}
   }
`;
}
export const landscapeWGSL=resolveLandscape(true);
export const regionalWGSL=reliefWGSL+resolveLandscape(false);
