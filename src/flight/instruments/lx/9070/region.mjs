import snapshot from './sectors.mjs';
import {closest} from './route.mjs';
const factor=111320;
export function project([lon,lat],{lat:latitude,lon:longitude}){
 return {x:(lon-longitude)*factor*Math.cos(latitude*Math.PI/180),z:(latitude-lat)*factor};
}
export const projectSectors=origin=>snapshot.zones.map((a,index)=>{
 const rings=a.rings.map(r=>r.map(p=>project(p,origin))),xs=rings.flat().map(p=>p.x),zs=rings.flat().map(p=>p.z);
 const ceiling=a.upper.match(/^(\d+)\s*(?:FT|fot) AMSL$/i);
 return {...a,index,rings,ceiling:ceiling?+ceiling[1]*.3048:null,
  west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};
});
export function locate(area,p){
 let inside=false,d=Infinity;
 for(const ring of area.rings){
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   d=Math.min(d,closest(a,b,p));
   if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
 }
 return inside?0:d;
}
const overlaps=(a,p,r)=>a.west<=p.x+r&&a.east>=p.x-r&&a.north<=p.z+r&&a.south>=p.z-r;
export function nearby(p,r,sectors){
 if(![2,3].includes(p.fix)||![p.x,p.z].every(Number.isFinite))return [];
 return sectors.filter(a=>overlaps(a,p,r)).map(a=>({a,d:locate(a,p)})).filter(t=>t.d<=r)
  .sort((a,b)=>a.d-b.d||a.a.index-b.a.index);
}
export function warningFor(f,sectors){
 if(f.fix!==3||![f.east,f.north,f.altitudeM].every(Number.isFinite))return null;
 const speed=Math.hypot(f.east,f.north);
 const end={x:f.x+60*f.east,z:f.z-60*f.north};
 const side=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
 for(const {a,d} of nearby(f,1000+speed*60,sectors)){
  if(a.ceiling!=null&&a.ceiling+100<f.altitudeM)continue;
  const crosses=a.rings.some(r=>r.some((q,i)=>{
   if(!i)return false;
   const p=r[i-1];
   return side(f,end,p)*side(f,end,q)<0&&side(p,q,f)*side(p,q,end)<0;
  }));
  if(d>1000&&!crosses)continue;
  return {name:a.name,status:d===0?'Within footprint':crosses?'Ahead':'Near',unknown:a.ceiling==null||a.lower!=='GND'};
 }
 return null;
}
export function paintBoundaries(c,pos,origin,span,selected,sectors){
 for(const a of sectors){
  if(!overlaps(a,origin,span))continue;
  const color=a.type==='CTR'||a.type==='TIZ'?'#2059a8':'#af2144';
  c.beginPath();
  for(const ring of a.rings){
   ring.forEach((p,i)=>c[i?'lineTo':'moveTo'](...pos(p.x,p.z)));c.closePath();
  }
  c.fillStyle=color+(a.index===selected?'48':'14');c.fill('evenodd');
  c.strokeStyle=color;c.lineWidth=a.index===selected?3.5:1.6;c.stroke();
 }
}
export function drawRegion(c,s,box,text){
 const list=nearby(s.nav,s.wide?150000:20000,s.config.sectors);
 box(0,0,480,800,'#05090c');
 text('Airspace     /     '+(s.wide?'150 km':'20 km'),240,47,27);
 text('12 DEC 2026     ·     Partial     ·     Activity unknown',240,86,17,'#ffe294');
 if(!list.length){
  text(!s.nav.fix?'Position unavailable':'No matching polygons in snapshot',240,265,22);
  text('Use REGION for the wider area',240,320,20,'#86dafe');return;
 }
 const i=Math.min(s.focus,list.length-1),{a,d}=list[i];
 box(12,119,456,340,'#dce6ea');
 const ox=(a.east+a.west)/2,oz=(a.north+a.south)/2;
 const k=Math.min(399/Math.max(1,a.east-a.west),278/Math.max(1,a.south-a.north));
 const pos=(x,z)=>[240+(x-ox)*k,289+(z-oz)*k];
 c.save();c.beginPath();c.rect(12,119,456,340);c.clip();
 paintBoundaries(c,pos,{x:ox,z:oz},250/k,a.index,s.config.sectors);
 const [x,y]=pos(s.frame.x,s.frame.z);
 box(x-5,y-5,10,10,'#121c26');
 c.restore();
 text('N ↑',43,145,19,'#13294c');
 const km=[.1,.2,.5,1,2,5,10,20,50,100].filter(v=>v*1000*k<125).at(-1);
 if(km){
  const w=km*1000*k;
  box(450-w,442,w,3,'#13294c');box(450-w,437,2,6,'#13294c');box(448,437,2,6,'#13294c');
  text(km+' km',450-Math.max(w/2,32),424,16,'#13294c');
 }
 text((i+1)+' / '+list.length+'     '+(d/1000).toFixed(1)+' km to area',240,497,21,'#b0dcef');
 text(a.name,240,541,26);
 text([({D:'Danger area',R:'Restricted area'})[a.type]??a.type,a.category&&'Class '+a.category].filter(Boolean).join('   ·   '),240,586,22);
 text(a.lower+'   —   '+a.upper,240,630,24,'#ffe294');
 text('PAGE   browse boundaries',240,685,18);text('Luftfartstilsynet / dronesoner.no',240,720,16,'#aecde1');
}
