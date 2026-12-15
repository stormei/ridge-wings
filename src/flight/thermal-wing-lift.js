import {ARCUS_ESTIMATES} from '../aircraft/arcus/arcus-s-config.js';

export const thermalRollProperty='flightline/thermal-roll-coefficient';

// Approximate each half-wing by its lift-weighted spanwise station. The LS8
// lift curve gains 1.5259 CL from -3° to 13° in attached flow.
const stationFraction=.2;
export const thermalWingLiftSlopes={ls8:1.5259/(16*Math.PI/180),arcus:ARCUS_ESTIMATES.clAlpha};

export function createThermalWingLift(sampleThermal,liftSlope=thermalWingLiftSlopes.ls8){
 let target=0,filtered=0;
 return {
  reset(){target=filtered=0;},
  sample(position,{heading,bank,pitch,span,airspeed}){
   if(!(span>0&&airspeed>10)){target=0;return;}
   const station=span*stationFraction;
   const rollCos=Math.cos(bank),rollSin=Math.sin(bank);
   const headingCos=Math.cos(heading),headingSin=Math.sin(heading);
   const pitchSin=Math.sin(pitch);
   // Right wing in the world's east/up/south frame. Positive bank lowers it.
   const x=station*(headingCos*rollCos+headingSin*pitchSin*rollSin);
   const y=-station*Math.cos(pitch)*rollSin;
   const z=station*(headingSin*rollCos-headingCos*pitchSin*rollSin);
   const left=sampleThermal({x:position.x-x,y:position.y-y,z:position.z-z});
   const right=sampleThermal({x:position.x+x,y:position.y+y,z:position.z+z});
   // Positive JSBSim roll is right wing down. The symmetric lift already
   // comes from the centre wind. Apply only the antisymmetric increment.
   const deltaAlpha=(left-right)*rollCos*Math.cos(pitch)/airspeed;
   const boundedAlpha=Math.max(-.12,Math.min(.12,deltaAlpha));
   target=Number.isFinite(boundedAlpha)?stationFraction*.5*liftSlope*boundedAlpha:0;
  },
  step(dt){
   filtered+=(target-filtered)*(-Math.expm1(-dt/.25));
   return filtered;
  }
 };
}
