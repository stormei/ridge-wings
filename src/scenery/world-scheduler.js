// Metres east/south. Integrate the measured ground track, so looking around
// cannot steer prefetch. A sustained bank bends the path around the thermal.
export function forecast(vx,vz,rate=0){
 const speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||speed<3)vx=vz=rate=0;
 const circling=Math.abs(rate)>.055;
 function offset(t){
  if(!circling)return {x:vx*t,z:vz*t};
  const a=Math.sin(t*rate)/rate,b=(1-Math.cos(t*rate))/rate;
  return {x:vx*a-vz*b,z:vz*a+vx*b};
 }
 const near=offset(15),far=offset(60),regional=offset(120);
 // Use the circle centre for long-range sheet selection. The tangent
 // otherwise sweeps several kilometres on every turn.
 if(circling){regional.x=-vz/rate;regional.z=vx/rate;}
 return {vx,vz,circling,near,far,offset,regional:{vx:regional.x/120,vz:regional.z/120}};
}

export function createWorldScheduler(now=()=>performance.now()){
 const stats={frames:0,limited:0,deferred:0,forced:0,maxAge:0,peaks:0,
  generationMs:0,packingMs:0,turnMs:0,apronMs:0,settlementMs:0,forestUploadBytes:0};
 const waits=new Map();
 let track=forecast(0,0),time,x,z,rate=0,spent=0,limit=0,pressure=false;
 function begin(stamp,position,motion,stressed,allowance=4.6){
  const dt=(stamp-time)*.001;
  let {vx,vz}=motion;
  const jump=Math.hypot(position.x-x,position.z-z)>1500;
  if(jump)vx=vz=0;
  if(dt>0&&dt<.5&&Math.hypot(vx,vz)>8&&Math.hypot(track.vx,track.vz)>8){
   const delta=Math.atan2(track.vx*vz-track.vz*vx,track.vx*vx+track.vz*vz);
   rate+=(Math.max(-.65,Math.min(.65,delta/dt))-rate)*(1-Math.exp(-dt/.65));
  }else rate=0;
  track=forecast(vx,vz,rate);
  time=stamp;x=position.x;z=position.z;
  pressure=stressed;
  spent=0;limit=pressure?3.1:allowance;
  stats.frames++;stats.circling=track.circling;
  if(pressure)stats.limited++;
 }
 function charge(ms){
  if(spent<=limit&&spent+ms>limit)stats.peaks++;
  spent+=ms;
 }
 // Optional preparation may slip three frames. Always run contact, traffic
 // and already visible transforms outside this admission check.
 function run(key,task,urgent=false){
  const age=waits.get(key)??0;
  if(!urgent&&(pressure||spent>=limit)&&age<3){
   waits.set(key,age+1);stats.deferred++;stats.maxAge=Math.max(stats.maxAge,age+1);
   return false;
  }
  if(age===3)stats.forced++;
  waits.delete(key);
  const start=now();
  task();
  const elapsed=now()-start;
  if(key==='apron')stats.apronMs+=elapsed;
  else stats.settlementMs+=elapsed;
  charge(elapsed);
  return true;
 }
 function slice(request,min,used=0){
  return Math.min(request,Math.max(min,limit-spent-used));
 }
 return {begin,stats,run,slice,charge,get track(){return track;},
  get pressure(){return pressure;},get full(){return spent>=limit&&limit>0;}};
}
