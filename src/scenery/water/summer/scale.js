// Ported from the WebGPU fjord comparison; metres, seconds and optics retained.
// Metres and seconds, with no camera-height-dependent animation clock.
export function gravityWave(wavelengthM,depthM=80){
 const k=2*Math.PI/wavelengthM;
 const omega=Math.sqrt(9.81*k*Math.tanh(k*depthM));
 return {k,omega,periodS:2*Math.PI/omega,phaseSpeedMps:omega/k};
}
export const CREST_BANDS=[
 {wavelengthM:7,amplitudeM:.024,angle:.1745},
 {wavelengthM:11.3,amplitudeM:.014,angle:.61},
 {wavelengthM:5.1,amplitudeM:.007,angle:-.32},
];
// A smooth conservative resolution rule. Lost slope energy is transferred to
// microfacet roughness, so filtering does not turn distant water into glass.
export function resolvedWaveWeight(wavelengthM,metresPerPixel){
 const t=Math.max(0,Math.min(1,(wavelengthM/Math.max(.0001,metresPerPixel)-2)/6));
 return t*t*(3-2*t);
}
export function applySummerFjord(shader){
 const replace=(from,to)=>{if(!shader.fragmentShader.includes(from))throw Error('Summer fjord anchor missing: '+from);shader.fragmentShader=shader.fragmentShader.replace(from,to);};
 // The original laboratory blend bends phase coordinates and rescales waves.
 // Here each field stays in metres: its original gravity-wave dispersion and
 // native 16/60 m domains determine speed. Independent fields reduce repetition.
 const start=shader.fragmentShader.indexOf('vec4 fjordUntiledMoments(');
 const end=shader.fragmentShader.indexOf('\n vec4 rwWaveSample(',start);
 if(start<0||end<0)throw Error('Summer fjord FFT sampling anchors missing');
 shader.fragmentShader=shader.fragmentShader.slice(0,start)+`
 vec4 fjordUntiledMoments(sampler2D field,vec2 uv){
  return textureGrad(field,uv,dFdx(uv),dFdy(uv));
 }
 `+shader.fragmentShader.slice(end);
 // Conservative extra footprint filtering on top of hardware mip filtering.
 // 2 m and 8 m are representative bands, not an exact spectral integration.
 replace('vec2 slope=a.xy+b.xy;',`
 float summerFootprint=max(length(dFdx(p)),length(dFdy(p)));
 float summerFine=smoothstep(2.,8.,2./max(.0001,summerFootprint));
 float summerCoarse=smoothstep(2.,8.,8./max(.0001,summerFootprint));
 float summerWind=sqrt(clamp(rwWind/.21,0.,2.));
 a.xy*=summerFine*summerWind;a.zw*=summerWind*summerWind;
 b.xy*=summerCoarse*summerWind;b.zw*=summerWind*summerWind;
 vec2 slope=a.xy+b.xy;`);
 // Local slope modulation must scale its second moment consistently. The
 // laboratory profile otherwise animates finite waves even at zero wind.
 // Broad roughness lanes dominate from the air. Individual glitter clusters
 // fade once fewer than eight pixels cover a cluster, retaining mean sun energy.
 replace('float rwClusterResolved=1.-smoothstep(.25,1.,rwClusterFootprint);',
  'float rwClusterResolved=1.-smoothstep(.06,.22,rwClusterFootprint);');
 replace('float rwClusterGain=1.+.75*', 'float rwClusterGain=1.+.40*');
 replace('float rwGlintWeight=.22*', 'float rwGlintWeight=.14*');
 // Broad patches evolve on a fjord scale; they are roughness regions, not
 // animated blue paint. No new textures, simulation dispatches or render passes.
 replace('vec2 rwPatchP=(rwP-vec2(rwTime*.22,0.))/vec2(850.,300.);',
  'vec2 rwPatchP=(rwP-vec2(rwTime*.10,0.))/vec2(1400.,450.);');
}
