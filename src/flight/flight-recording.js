// Simulation-time samples: pausing the flight does not add phantom track points.
export function createFlightRecorder({interval=.5,maxSamples=21600}={}){
 let flight=null,time=0,next=0;
 return {
  start(meta){flight={version:1,id:globalThis.crypto?.randomUUID?.()??String(Date.now()),created:new Date().toISOString(),meta,samples:[]};time=0;next=0;},
  step(dt,read){if(!flight)return;time+=dt;if(time+1e-8<next)return;next=time+interval;const s=read();if(!['x','y','z','ground','speed','vs'].every(k=>Number.isFinite(s[k])))return;flight.samples.push({t:time,...s});if(flight.samples.length>maxSamples)flight.samples.splice(1,1);},
  mark(){
   const marks=flight?.meta.markers;
   if(!marks||marks.length>=100)return 0;
   marks.push(Number(time.toFixed(2)));
   return marks.length;
  },
  finish(){const result=flight;flight=null;return result?.samples.length>=2?result:null;},
  get active(){return !!flight;}
 };
}
export function flightStats(samples){
 let distance=0,gain=0,climbing=0,gliding=0;
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i],dt=b.t-a.t;distance+=Math.hypot(b.x-a.x,b.z-a.z);gain+=Math.max(0,b.y-a.y);if(b.vs>.3)climbing+=dt;else gliding+=dt;}
 return {duration:samples.at(-1)?.t??0,distance,gain,climbing,gliding,averageClimb:climbing?samples.slice(1).reduce((n,b,i)=>n+(b.vs>.3?b.vs*(b.t-samples[i].t):0),0)/climbing:0};
}
export function replaySample(samples,time){
 if(!samples.length)return null;let lo=0,hi=samples.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(samples[mid].t<=time)lo=mid;else hi=mid-1;}
 const a=samples[lo],b=samples[Math.min(lo+1,samples.length-1)],f=b.t>a.t?Math.max(0,Math.min(1,(time-a.t)/(b.t-a.t))):0,result={...a};
 for(const k of ['t','x','y','z','ground','speed','vs','lift','thermal','ridge','windEast','windNorth','wave','rotorUp','valleyEast','valleyNorth','turbulence','teVario','bank'])if(Number.isFinite(a[k]))result[k]=a[k]+((b[k]??a[k])-a[k])*f;
 for(const k of ['coreX','coreZ']){
  if(Number.isFinite(a[k])&&Number.isFinite(b[k]))result[k]=a[k]+(b[k]-a[k])*f;
  else if(f>0)delete result[k];
 }
 result.psi=(a.psi??0)+Math.atan2(Math.sin((b.psi??0)-(a.psi??0)),Math.cos((b.psi??0)-(a.psi??0)))*f;
 return result;
}
export function replayRange(samples,start,end){
 if(!samples.length)return [];
 start=Math.max(start,samples[0].t);end=Math.min(end,samples.at(-1).t);
 if(!(end>start))return [];
 return [replaySample(samples,start),...samples.filter(s=>s.t>start&&s.t<end),replaySample(samples,end)];
}
export function thermalCoreOffset(sample){
 if(!Number.isFinite(sample.coreX)||!Number.isFinite(sample.coreZ))return null;
 return {east:sample.x-sample.coreX,north:sample.coreZ-sample.z};
}
export function captureReplayTerrain(samples,height,size=65){
 const xs=samples.map(s=>s.x),zs=samples.map(s=>s.z),pad=1200;
 const bounds={minX:Math.min(...xs)-pad,maxX:Math.max(...xs)+pad,minZ:Math.min(...zs)-pad,maxZ:Math.max(...zs)+pad};
 const heights=[];for(let z=0;z<size;z++)for(let x=0;x<size;x++)heights.push(height(bounds.minX+x/(size-1)*(bounds.maxX-bounds.minX),bounds.minZ+z/(size-1)*(bounds.maxZ-bounds.minZ)));
 return {size,bounds,heights};
}
function database(){return new Promise((resolve,reject)=>{const request=indexedDB.open('ridgewings-flight-log',1);request.onupgradeneeded=()=>request.result.createObjectStore('flights',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
export async function saveFlight(flight){const db=await database();try{await new Promise((resolve,reject)=>{const tx=db.transaction('flights','readwrite'),store=tx.objectStore('flights');store.put(flight);const req=store.getAll();req.onsuccess=()=>{const rows=req.result.sort((a,b)=>b.created.localeCompare(a.created));rows.slice(20).forEach(row=>store.delete(row.id));};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
export async function loadFlights(){const db=await database();try{return await new Promise((resolve,reject)=>{const req=db.transaction('flights').objectStore('flights').getAll();req.onsuccess=()=>resolve(req.result.sort((a,b)=>b.created.localeCompare(a.created)));req.onerror=()=>reject(req.error);});}finally{db.close();}}
