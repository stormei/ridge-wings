// Ported from the WebGPU fjord comparison; metres, seconds and optics retained.
// Visual approximation of the sheltered lake at 5:12 and 15:50 in
// https://www.youtube.com/watch?v=TM8mD6aZIpE . These are artistic settings,
// not measured weather or a reconstruction of the proprietary MSFS shader.
// Keep the native two-field FFT, footprint filtering and weather-lit Fresnel.
export const VIDEO_WATER_V1_TUNING = Object.freeze({
 fine:.82, coarse:.38, waveSize:.7, waveSpeed:.65,
 directionSpread:.6, scaleVariation:.35, irregularity:.2, waveSeed:0,
 patchScale:.45, patchStrength:.38, patchMotion:.25, patchEvolution:.15,
 roughness:.72, reflection:1, body:.65, absorption:1, depth:80,
 foam:0, sunStrength:1, sparkle:.65, sparkleWidth:1.2,
});

export const VIDEO_WATER_CLOSEUP_TUNING = Object.freeze({
 ...VIDEO_WATER_V1_TUNING,
 fine:.86, coarse:.52, waveSize:.8,
 // Dispersion time follows sqrt(wavelength scale), keeping short waves from
 // looking like slow-motion swell. A small coherent drift is applied below.
 waveSpeed:Math.sqrt(.8), directionSpread:.42, scaleVariation:.3,
 irregularity:.08, roughness:.78, sparkle:.55,
});

function replaceRequired(shader,from,to){
 if(!shader.fragmentShader.includes(from))throw Error('Video water shader anchor missing: '+from);
 shader.fragmentShader=shader.fragmentShader.replace(from,to);
}

export function applyVideoWaterOptics(shader,previous=false,summer=false){
 // Keep shore silhouettes readable while preserving resolved ripple distortion.
 // The normal shader's isotropic blur erases too much distant reflected detail
 // in this calm-water reference. Derivative-based minification still wins.
 replaceRequired(shader,'roughnessFactor*roughnessFactor*rwSize.x*.30','roughnessFactor*roughnessFactor*rwSize.x*.18');
 if(previous)return;
 // Longer phase-blend regions and gentler spatial bending let individual
 // ripples propagate instead of appearing to boil inside stationary cells.
 // Sampling count and derivative-based anti-aliasing remain unchanged.
 replaceRequired(shader,'-.5)*.75;','-.5)*.22;');
 replaceRequired(shader,'(warped*1.17)','(warped*.61)');
 if(!summer)replaceRequired(shader,'p/=we_waveSize;','p=(p-vec2(rwTime*.12,rwTime*.025))/we_waveSize;');
 // The old confidence function faded large offsets all the way back to an
 // undistorted mirror, causing flat bands between distorted facets. Smoothly
 // compress excursions instead, retaining continuous wave-normal response.
 replaceRequired(shader,
  'float rwRayConfidence=(1.-smoothstep(.04,.12,rwShift))*smoothstep(0.,.03,rwWaveRay.y);\n  rwUv=mix(rwUv,rwRayUv,rwRayConfidence);',
  'float rwRayConfidence=smoothstep(0.,.03,rwWaveRay.y);\n  vec2 rwBoundedShift=(rwRayUv-rwUv)/sqrt(1.+pow(rwShift/.035,2.));\n  rwUv+=rwBoundedShift*rwRayConfidence;');
}

// Moderate 7 kt summer breeze: physical metre/second FFT phase evolution.
// This is an estimated condition, not a measured climatology or sea state.
export const VIDEO_WATER_TUNING=Object.freeze({
 ...VIDEO_WATER_CLOSEUP_TUNING, fine:.65,coarse:.55,waveSize:1,waveSpeed:1,
 directionSpread:.25,scaleVariation:0,irregularity:0,
 patchScale:1,patchStrength:.75,patchMotion:0,patchEvolution:.1,
 roughness:1.08,body:.75,sparkle:.4,sparkleWidth:1.25,
});
