import {createLocalFrame} from '../simulation/local-frame.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];

export function readIgc(text,airport){
 const frame=createLocalFrame(airport),points=[];
 const date=text.match(/^HFDTE(?:DATE:)?(\d\d)(\d\d)(\d\d)/m);
 if(!date)throw Error('Missing IGC date');
 const day='20'+date[3]+'-'+date[2]+'-'+date[1];
 if(!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Invalid IGC date');
 const type=text.match(/^H[FO]GTY[^:\r\n]*:([^\r\n]+)/m)?.[1].trim().slice(0,48)||'Glider';
 let midnight=0,first,previous;
 for(const line of text.split(/[\r\n]+/)){
  const m=/^B(\d{2})(\d{2})(\d{2})(\d{2})(\d{5})([NS])(\d{3})(\d{5})([EW])A(-\d{4}|\d{5})(-\d{4}|\d{5})$/.exec(line.slice(0,35));
  if(!m||m[1]>23||m[2]>59||m[3]>59||m[5]>=60000||m[8]>=60000)continue;
  let utc=m[1]*3600+m[2]*60+Number(m[3])+midnight;
  if(utc<previous-43200){midnight+=86400;utc+=86400;}
  if(utc<=previous)continue;
  const lat=(Number(m[4])+m[5]/60000)*(m[6]==='N'?1:-1);
  const lon=(Number(m[7])+m[8]/60000)*(m[9]==='E'?1:-1);
  if(Math.abs(lat)>90||Math.abs(lon)>180)continue;
  first??=utc;previous=utc;
  const {x,z}=frame.toLocal(lat,lon);
  if(Math.max(Math.abs(x),Math.abs(z))>50000)throw Error('Choose a track within 50 km east/west and north/south of Frya.');
  points.push({x,z,t:utc-first,pressure:Number(m[10]),gps:Number(m[11])});
 }
 if(points.length<30||points.at(-1).t<60)throw Error('Too few valid IGC fixes');
 const duration=points.at(-1).t;
 const pressure=points.some(p=>p.pressure!==points[0].pressure);
 const channel=pressure?'pressure':'gps';
 // Frya departures can be levelled at the runway. Do not force an air start down.
 const launch=points[0],near=Math.hypot(launch.x,launch.z)<1000&&Math.abs(launch.gps-airport.elevationM)<130;
 const offset=near?airport.elevationM+1-median(points.slice(0,8).map(p=>p[channel])):0;
 for(const p of points)p.y=p[channel]+offset-airport.elevationM;
 function fix(time){
  const t=clamp(time,0,duration);
  let l=0,h=points.length-1;
  while(h-l>1){const mid=(l+h)>>1;if(points[mid].t<=t)l=mid;else h=mid;}
  const a=points[l],b=points[h],f=(t-a.t)/(b.t-a.t);
  return {t,x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:a.y+(b.y-a.y)*f,gap:b.t-a.t>10&&f>0&&f<1};
 }
 function motion(t){
  const a=fix(t-2),b=fix(t+2),dt=b.t-a.t||1;
  return {heading:Math.atan2(b.x-a.x,a.z-b.z),gs:Math.hypot(b.x-a.x,b.z-a.z)/dt,vs:(b.y-a.y)/dt};
 }
 function at(t){
  const p=fix(t),v=motion(p.t);
  const omega=angle(motion(p.t+2).heading-motion(p.t-2).heading)/4;
  return {...p,...v,bank:clamp(Math.atan2(v.gs*omega,9.81),-1,1)};
 }
 const cores=[];
 for(let t=60;t<=duration-60;t+=15){
  const p=Array.from({length:46},(_,i)=>fix(t-45+i*2));
  if(p.some(x=>x.gap))continue;
  const core=fitCircle(p);
  if(core)cores.push(core);
 }
 return {day,type,first,duration,points,channel,offset,at,cores,fix};
}

// Centre of a circle fitted to the ground velocity vectors estimates drift.
// Removing drift before averaging positions prevents a translated orbit widening the core.
function fitCircle(p){
 const v=p.slice(1).map((b,i)=>[(b.x-p[i].x)/2,(b.z-p[i].z)/2]);
 let turn=0,total=0;
 for(let i=1;i<v.length;i++){
  const d=angle(Math.atan2(...v[i])-Math.atan2(...v[i-1]));
  turn+=d;total+=Math.abs(d);
 }
 if(Math.abs(turn)<Math.PI*3||Math.abs(turn)<.8*total)return null;
 const mx=mean(v.map(a=>a[0])),mz=mean(v.map(a=>a[1]));
 let xx=0,xz=0,zz=0,xb=0,zb=0;
 for(const [u,w] of v){
  const x=u-mx,z=w-mz,b=(u*u+w*w)/2;
  xx+=x*x;xz+=x*z;zz+=z*z;xb+=x*b;zb+=z*b;
 }
 const det=xx*zz-xz*xz;
 if(det<1)return null;
 const east=(xb*zz-zb*xz)/det,south=(zb*xx-xb*xz)/det;
 const speeds=v.map(([u,w])=>Math.hypot(u-east,w-south)),speed=median(speeds);
 const climb=(p.at(-1).y-p[0].y)/90;
 if(speed<16||speed>50||Math.hypot(east,south)>25||mean(speeds.map(s=>(s-speed)**2))>16||climb<.3)return null;
 const t=p[0].t+45;
 const x=mean(p.map(q=>q.x-east*(q.t-t))),z=mean(p.map(q=>q.z-south*(q.t-t)));
 const radius=median(p.map(q=>Math.hypot(q.x-x-east*(q.t-t),q.z-z-south*(q.t-t))));
 return {t,x,z,y:mean(p.map(q=>q.y)),east,south,radius,climb};
}

export function reconstructedAir(cores,t,p){
 let best=0;
 for(const c of cores){
  const dt=t-c.t;
  if(Math.abs(dt)>105||Math.abs(p.y-c.y)>600)continue;
  const d=Math.hypot(p.x-c.x-c.east*dt,p.z-c.z-c.south*dt);
  const r=Math.max(65,c.radius);
  const falloff=Math.exp(-.5*(d/r)**2);
  best=Math.max(best,Math.min(6,(c.climb+.8)*Math.exp(.5))*falloff*
   clamp((105-Math.abs(dt))/60,0,1)*clamp((600-Math.abs(p.y-c.y))/350,0,1));
 }
 return best;
}

// Score the independent model along observed circles, without feeding the inferred cores back.
// Fit on early non-overlapping windows only. Hold the later windows out.
export function calibrate(track,sample){
 const rows=[];
 for(const c of track.cores){
  if(rows.length&&c.t-rows.at(-1).t<90)continue;
  let background=0,thermal=0;
  for(let i=-40;i<=40;i+=10){
   const a=sample(track.fix(c.t+i),c.t+i);
   background+=(a.up-a.thermal-.8)/9;thermal+=a.thermal/9;
  }
  rows.push({t:c.t,observed:c.climb,background,thermal,baseline:background+thermal});
 }
 const split=Math.ceil(rows.length/2),fit=rows.slice(0,split),test=rows.slice(split);
 const energy=fit.reduce((s,r)=>s+r.thermal**2,0);
 const gain=energy>.05&&test.length?clamp(fit.reduce((s,r)=>s+r.thermal*(r.observed-r.background),0)/energy,.65,1.35):1;
 const error=k=>test.length?mean(test.map(r=>Math.abs(r.observed-r.background-k*r.thermal))):null;
 return {rows,split,gain,before:error(1),after:error(gain)};
}
