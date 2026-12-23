const G=9.80665;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// S3 manual: 1.5 s needle damping and 20 s integrator defaults. Mechanical
// damping is a simulator choice, not a claim about a particular Winter model.
export function createVariometer({electronicTau=1.5,mechanicalTau=2.5,averageSeconds=20}={}){
 let previous=null,probe=0,audio=0,electronic=0,mechanical=0,raw=0,average=0,history=[],head=0,duration=0,sum=0;
 return {
  setDamping(seconds){electronicTau=clamp(seconds,.1,5)},
  reset({altitudeM,tasMps,verticalMps=0}){previous={altitudeM,tasMps};probe=audio=electronic=mechanical=raw=average=verticalMps;history=[];head=0;duration=sum=0},
  update({altitudeM,tasMps,dt}){
   if(!Number.isFinite(altitudeM)||!Number.isFinite(tasMps)||!Number.isFinite(dt)||dt<=0)return this.read();
   if(!previous){this.reset({altitudeM,tasMps});return this.read()}
   // Both potential and kinetic energy over the SAME simulation interval.
   // No separately delayed IAS derivative to introduce false pull-up lift.
   raw=((altitudeM-previous.altitudeM)+(tasMps*tasMps-previous.tasMps*previous.tasMps)/(2*G))/dt;
   previous={altitudeM,tasMps};
   // A quicker acoustic channel leads the needle. Two low passes and
   // bounded probe travel reject one-tick energy spikes without clipping
   // the energy integrator or changing the pilot's selected needle lag.
   probe+=(clamp(raw,-12,12)-probe)*-Math.expm1(-dt/Math.min(.14,electronicTau*.25));
   audio+=(probe-audio)*-Math.expm1(-dt/(electronicTau*.4));
   electronic+=(raw-electronic)*(-Math.expm1(-dt/electronicTau));
   mechanical+=(raw-mechanical)*(-Math.expm1(-dt/mechanicalTau));
   history.push({dt,value:raw});duration+=dt;sum+=raw*dt;
   while(duration>averageSeconds&&head<history.length){const entry=history[head],take=Math.min(entry.dt,duration-averageSeconds);sum-=entry.value*take;duration-=take;entry.dt-=take;if(entry.dt<1e-9)head++;else break}
   if(head>4096){history=history.slice(head);head=0}
   average=duration>0?sum/duration:raw;return this.read();
  },
  read(){return {raw,electronic,mechanical,average,audio}}
 };
}

// Continuous phase, unlike (absoluteTime % changingPeriod). Hysteresis prevents
// threshold chatter. Pitch/cadence are an S3-style profile, not firmware cloning.
export function createVarioTone(){
 let phase=0,last=null,mode='silent';
 return {reset(){phase=0;last=null;mode='silent'},update(lift,time,active=true){
  const dt=last===null?0:clamp(time-last,0,.25);last=time;
  if(!active){phase=0;mode='silent';return {frequency:420,gain:0,phase,mode}}
  const old=mode;
  if(lift>(mode==='climb'?.10:.18))mode='climb';else if(lift<(mode==='sink'?-.65:-.8))mode='sink';else mode='silent';
  if(mode==='climb'){
   if(old!=='climb')phase=0;
   else phase=(phase+dt/Math.max(.20,.66-clamp(lift,0,5)*.078))%1;
   return {frequency:520+clamp(lift,0,5)*105,gain:phase<.46?.045:0,phase,mode};
  }
  return {frequency:Math.max(170,255-Math.min(Math.max(-lift,0),5)*18),gain:mode==='sink'?.022:0,phase,mode};
 }};
}
