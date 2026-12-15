// Retrieved 2026-11-10. Numerical facts, not copied implementation.
export const ARCUS_FLIGHT_DATA = Object.freeze({
 manualUrl:'https://vinon-soaring.fr/en/preparing-your-flights/downloadable-documents/48-useful-documents/49-flights-manuals?download=7:arcus-aava-en',
 polarUrl:'https://github.com/XCSoar/XCSoar/blob/master/src/Polar/PolarStore.cpp',
 // XCSoar attributes these points to idaflieg measurements (2025).
 polarMassKg:704, polar:[[100,.6097],[130,.7199],[170,1.2116]],
 // September 2013 unpowered Arcus manual, forward CG, IAS (not CAS).
 stallMassKg:750, stallIasKph:{positive2:82,neutral:86,speed:93,landingBrakes:86},
 reversal:{massKg:600,speedKph:98,seconds:4.8,flap:'L'},
});
export const ARCUS_FLAP_SETTINGS=Object.freeze([
 {degrees:-12,label:'S'},{degrees:-8,label:'−2'},{degrees:-4,label:'−1'},
 {degrees:0,label:'0'},{degrees:4,label:'+1'},{degrees:8,label:'+2'},{degrees:12,label:'L'},
]);
// Convert steady shallow-glide data to aerodynamic coefficients. Using CL
// makes loading and bank effects emerge from forces, not a speed controller.
export const ARCUS_POLAR_COEFFICIENTS=ARCUS_FLIGHT_DATA.polar.map(([kph,sink])=>{
 const speed=kph/3.6,q=.5*1.225*speed*speed;
 const cl=704*9.80665/(q*15.59);
 return {cl,cd:cl*sink/Math.sqrt(speed*speed-sink*sink)};
}).sort((a,b)=>a.cl-b.cl);

// Manual constraints are outcomes, not identified aerodynamic derivatives.
export const ARCUS_HANDLING_EVIDENCE=Object.freeze({
 source:ARCUS_FLIGHT_DATA.manualUrl,
 cg:{forwardMm:50,aftMm:290,datum:'wing leading edge at root rib',section:'2.7'},
 trim:{lowKph:70,lowFlap:'L',highKph:200,highFlap:'S',cg:'mid',section:'4.5.3.1'},
 spin:{recoveryTurns:[.5,.75],recoverySpeedKph:[130,210],maxRecoveryHeightLossM:250,
  sustainedAt:'mid to aft CG',forwardCg:'rotation ceases after 0.5–1 turn; may become spiral dive',section:'3.5'},
 // No time histories or identified derivatives were located in public sources.
 identifiedPitchDerivatives:null,identifiedYawDerivatives:null,spinTimeHistory:null,
 investigationResults:'https://idaflieg.de/?page_id=1802',
});
