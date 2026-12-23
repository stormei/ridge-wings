import {ARCUS_ESTIMATES} from '../aircraft/arcus/arcus-s-config.js';

export const thermalRollProperty='flightline/thermal-roll-coefficient';

// Approximate each half-wing by its lift-weighted spanwise station. The LS8
// lift curve gains 1.5259 CL from -3° to 13° in attached flow.
const stationFraction=.2;
export const thermalWingLiftSlopes={as33:5.5,ls8:1.5259/(16*Math.PI/180),arcus:ARCUS_ESTIMATES.clAlpha};

export function createThermalWingLift(sampleThermal,liftSlope=thermalWingLiftSlopes.ls8,{as33=false}={}){
 // AS 33 CL rises from .25 to 1.018 over eight degrees. Fade that
 // attached-flow estimate near stall and limit unresolved sharp gradients.
 let target=0,filtered=0;
 return {
  reset(){target=filtered=0;},
  sample(position,{heading,bank,pitch,span,airspeed,grounded=false,alpha=0}){
   if(as33&&grounded){target=filtered=0;return;}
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
   if(as33){
    const attached=Math.min(1,Math.max(0,(14-Math.abs(alpha))/5));
    target=attached*.004*Math.tanh(target/.004);
   }
  },
  get coefficient(){return filtered;},
  step(dt){
   filtered+=(target-filtered)*(-Math.expm1(-dt/.25));
   return filtered;
  }
 };
}

// Keep the validated AS 33 asset intact. Add the same dimensionless input
// used by LS8 and Arcus only when loading the interactive flight model.
export function withAs33WingAir(xml){
 const axis='<axis name="ROLL">';
 if(!xml.includes(axis)||!xml.includes('</flight_control>'))throw Error('Missing AS 33 roll axis or controls');
 return xml.replace('</flight_control>',`<property value="0">${thermalRollProperty}</property></flight_control>`)
  .replace(axis,`${axis}
    <function name="aero/moment/wing-air">
     <product>
      <property>aero/qbar-psf</property>
      <property>metrics/Sw-sqft</property>
      <property>metrics/bw-ft</property>
      <property>${thermalRollProperty}</property>
     </product>
    </function>`);
}

// Same property units and attitude convention in the browser and headless runs.
export function sampleWingAir(wing,position,get){
 wing.sample(position,{
  heading:get('attitude/psi-rad'),bank:get('attitude/phi-rad'),pitch:get('attitude/theta-rad'),
  span:get('metrics/bw-ft')*.3048,airspeed:get('velocities/vt-fps')*.3048,
  grounded:get('gear/wow')>.5,alpha:get('aero/alpha-deg')
 });
}
