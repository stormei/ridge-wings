// Deardorff (1970): surface virtual potential temperature flux in K m/s,
// depth in m AGL and mixed-layer virtual potential temperature in K.
export function convectiveVelocity(depth, flux, virtualTemperature) {
 return depth>0&&flux>0&&virtualTemperature>0
  ?Math.cbrt(9.80665*depth*flux/virtualTemperature):0;
}

// Lenschow et al. (1980) ensemble variance relative to w* squared.
export function convectiveVariance(fraction) {
 if(fraction<=0||fraction>1)return 0;
 return 1.8*fraction**(2/3)*(1-.8*fraction)**2;
}

const variancePeak=1/(4*.8);
const sigmaPeak=Math.sqrt(convectiveVariance(variancePeak));

export function plumeFieldFactor(fraction, referenceRadius, actualRadius) {
 // For separated, self-similar cores distributed at fixed density,
 // horizontal variance is proportional to core area times amplitude squared.
 return Math.sqrt(convectiveVariance(fraction))/sigmaPeak*referenceRadius/actualRadius;
}

// Allen (2006), Table 1, dry Desert Rock mean pair used only as a preset
// anchor. The temperature and heat mapping are an engineering approximation.
const referenceDepth=1401;
const referenceSpeed=2.56;
const referenceTemperature=298.15;
const referenceFlux=referenceSpeed**3*referenceTemperature/(9.80665*referenceDepth);
export function presetConvectiveVelocity(depth, heat, temperature) {
 return convectiveVelocity(depth,referenceFlux*heat,temperature);
}

// Dimensionless integral of the squared Gaussian-minus-return-flow kernel.
// Use the undisplaced kernel to estimate resolved variance at one plume per
// trigger cell, omitting correlations and the modest shoulder displacement.
export const radialEnergyIntegral=Math.PI*(1+1/6.5-4/7.5);
