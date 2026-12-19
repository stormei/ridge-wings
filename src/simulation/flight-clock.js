// Accumulate fractional ticks so different frame partitions produce the same
// number of JSBSim steps. Cap long interruptions to avoid replaying a hidden tab.
export const flightStepSeconds=1/120;
export function createFlightClock(){
 let fraction=0;
 return {
  reset(){fraction=0;},
  advance(elapsedSeconds,rate){
   if(!Number.isFinite(elapsedSeconds)||!Number.isFinite(rate)||rate<0)
    throw new RangeError('Invalid flight clock input');
   const admitted=Math.min(.25,Math.max(0,elapsedSeconds))*rate;
   fraction+=admitted/flightStepSeconds;
   const steps=Math.floor(fraction+1e-10);
   fraction=Math.max(0,fraction-steps);
   return steps;
  }
 };
}
