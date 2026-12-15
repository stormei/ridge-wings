// Compact directional wave spectrum for the aerial showcase (metres/seconds).
// This is an analytic approximation, not an FFT ocean or a bathymetry model.
export const WATER_WAVE_COUNT=24;
export function createWaterSpectrum(windKnots=7,windFromDegrees=260){
 const speed=Math.max(0,Math.min(30,Number.isFinite(windKnots)?windKnots:7));
 const heading=(Number.isFinite(windFromDegrees)?windFromDegrees:260)*Math.PI/180;
 let seed=72341;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 return Array.from({length:WATER_WAVE_COUNT},(_,i)=>{
  // Jitter log-frequency bands and independent directions/phases. The old
  // geometric sequence of twelve infinite crests read as a woven lattice.
  const band=(i+random())/WATER_WAVE_COUNT;
  const wavelength=8*Math.pow(.022,band);
  const angle=heading+(random()-.5)*1.9;
  const k=2*Math.PI/wavelength;
  const slope=.023*Math.sqrt(speed/7)*Math.exp(-band)*(.75+random()*.5);
  return {x:-Math.sin(angle)*k,z:Math.cos(angle)*k,slope,phase:random()*Math.PI*2,omega:Math.sqrt(9.81*k)};
 });
}
