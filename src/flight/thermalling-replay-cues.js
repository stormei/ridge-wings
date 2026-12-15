import {replaySample,thermalCoreOffset} from './flight-recording.js';

const radians=Math.PI/180;
export const ghostPathSeconds=6;

export function compareGhostCoreDistance(cue,samples){
 const time=cue.t+ghostPathSeconds;
 const ghost=cue.ghost.at(-1);
 if(!ghost||!samples.length||time<samples[0].t||time>samples.at(-1).t)return null;
 const actual=thermalCoreOffset(replaySample(samples,time));
 if(!actual)return null;
 const actualDistance=Math.hypot(actual.east,actual.north);
 const ghostDistance=Math.hypot(ghost.east,ghost.north);
 return {actual,actualDistance,ghostDistance,closerBy:actualDistance-ghostDistance};
}

// Compare short, constant-speed arcs in the moving core's reference frame.
// This is a replay estimate of where a bank change could shift the circle.
function projectedPoint({point,east,north,speed,direction},rate,seconds){
 const angle=rate*seconds;
 const forward=speed*Math.sin(angle)/rate;
 const inward=direction*speed*(1-Math.cos(angle))/rate;
 return {east:point.east+east*forward+north*inward,north:point.north+north*forward-east*inward};
}

function projectedOffset(motion,rate){
 let distance=0;
 for(const seconds of [2,4,ghostPathSeconds]){
  const point=projectedPoint(motion,rate,seconds);
  distance+=Math.hypot(point.east,point.north);
 }
 return distance/3;
}

export function thermallingReplayCues(samples){
 const points=samples.map(thermalCoreOffset);
 const candidates=[];
 for(let i=2;i<samples.length-2;i++){
  const sample=samples[i],before=samples[i-2],after=samples[i+2];
  const point=points[i],a=points[i-2],b=points[i+2],duration=after.t-before.t;
  const bank=Math.abs(sample.bank),direction=Math.sign(sample.bank);
  if(!point||!a||!b||!(duration>=1&&duration<=3&&bank>=18&&bank<=44))continue;
  if(Math.sign(before.bank)!==direction||Math.sign(after.bank)!==direction)continue;
  const metres=Math.hypot(point.east,point.north);
  const eastSpeed=(b.east-a.east)/duration,northSpeed=(b.north-a.north)/duration;
  const speed=Math.hypot(eastSpeed,northSpeed);
  if(metres<25||speed<12)continue;
  const east=eastSpeed/speed,north=northSpeed/speed;
  const radial=(point.east*east+point.north*north)/metres;
  if(Math.abs(radial)<.3)continue;
  const action=radial<0?'ease':'tighten';
  const delta=action==='ease'?-8:8;
  const rate=9.81*Math.tan(bank*radians)/speed;
  const adjustedRate=9.81*Math.tan((bank+delta)*radians)/speed;
  const motion={point,east,north,speed,direction};
  const gain=projectedOffset(motion,rate)-projectedOffset(motion,adjustedRate);
  if(gain>=4)candidates.push({...point,t:sample.t,action,gain,motion,adjustedRate});
 }
 const cues=[];
 candidates.sort((a,b)=>b.gain-a.gain);
 for(const cue of candidates){
  if(cues.some(other=>other.action===cue.action||Math.abs(other.t-cue.t)<5))continue;
  const {motion,adjustedRate,...marker}=cue;
  const ghost=Array.from({length:ghostPathSeconds*4+1},(_,i)=>projectedPoint(motion,adjustedRate,i/4));
  cues.push({...marker,ghost});
 }
 return cues.sort((a,b)=>a.t-b.t);
}
