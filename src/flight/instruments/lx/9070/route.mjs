// Local Bjorli development coordinates only. Text data never becomes markup.
export const exampleCup=`name,code,country,lat,lon,elev,style
"BJORLI",ENLB,NO,6214.100N,00814.717E,583m,2
"START",S1,NO,6215.070N,00818.473E,950m,1
"VALLEY",V1,NO,6214.585N,00816.595E,760m,1
-----Related Tasks-----
"Bjorli practice","BJORLI","START","VALLEY","BJORLI","BJORLI"`;
function csv(line){
 const row=[];let word='',inside=false,closed=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'){
   if(inside&&line[i+1]==='"'){word+='"';i++}
   else if(inside){inside=false;closed=true}
   else if(!word&&!closed)inside=true;
   else throw Error('Invalid quote');
  }else if(!inside&&ch===','){row.push(word.trim());word='';closed=false}
  else if(!closed)word+=ch;
  else if(ch!==' ')throw Error('Unexpected text after quote');
 }
 if(inside)throw Error('Open quote');
 return [...row,word.trim()];
}
function degrees(value,latitude){
 const m=value?.match(latitude?/^(\d{2})(\d\d\.\d{3})([NS])$/:/^(\d{3})(\d\d\.\d{3})([EW])$/);
 if(!m||+m[2]>=60)throw Error('Invalid coordinate');
 const d=+m[1]+m[2]/60;
 if(d>(latitude?90:180))throw Error('Coordinate out of range');
 return /[SW]/.test(m[3])?-d:d;
}
export function parseCup(text,origin){
 if(!text?.trim()||text.length>100000)throw Error('Expected a small CUP text file');
 const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const header=csv(lines.shift()).map(x=>x.toLowerCase());
 const sep=lines.indexOf('-----Related Tasks-----');
 if(sep<2||sep>200||lines.length!==sep+2)throw Error('Provide 2–200 points and one simple task without options');
 const names=new Map();
 const points=lines.slice(0,sep).map((line,index)=>{
  const row=csv(line),get=name=>row[header.indexOf(name)];
  const name=get('name'),code=get('code');
  if(!name||names.has(name))throw Error('Missing or ambiguous waypoint name');
  const lat=degrees(get('lat'),true),lon=degrees(get('lon'),false);
  const elev=get('elev')?.match(/^(-?\d+(?:\.\d+)?)(m|ft)$/);
  if(!elev||!Number.isFinite(+elev[1])||!/^\d+$/.test(get('style')))throw Error('Check elevation unit and style');
  const style=+get('style'),x=(lon-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180),z=(origin.lat-lat)*111320;
  if(Math.max(Math.abs(x),Math.abs(z))>8000)throw Error('Point outside Bjorli test area');
  const p={name,code,id:'cup-'+index,x,z,elevationM:+elev[1]*(elev[2]==='ft'?.3048:1),landable:[2,3,4,5].includes(style)};
  names.set(name,p);return p;
 });
 const [title,...ids]=csv(lines.at(-1));
 if(ids.at(-1)==='')ids.pop();
 if(ids.length<4||ids.length>32)throw Error('Expected takeoff, start, finish and landing');
 const sequence=ids.map(name=>{
  if(!names.has(name))throw Error('Unresolved task point');
  return names.get(name);
 });
 const legs=sequence.slice(1,-1).map(p=>({...p,radius:200}));
 return {title:title||'Local task',points,legs};
}
export function closest(a,b,p){
 const dx=b.x-a.x,dz=b.z-a.z;
 const u=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(a.x+u*dx-p.x,a.z+u*dz-p.z);
}
export class Course {
 constructor(legs=[]){this.legs=legs;this.index=0;this.events=[];this.last=null;this.lock=null}
 sample(p){
  if(![p.x,p.z,p.tick].every(Number.isFinite)||![2,3].includes(p.fix)||!p.airborne){this.last=null;return}
  if(this.last&&p.tick<=this.last.tick)return;
  const a=this.last&&p.tick-this.last.tick<=120?this.last:p;
  this.last={x:p.x,z:p.z,tick:p.tick};
  const gate=this.legs[this.index];
  if(!gate)return;
  if(this.lock){
   if(Math.hypot(this.lock.x-p.x,this.lock.z-p.z)<=this.lock.radius)return;
   this.lock=null;
   if(Math.hypot(gate.x-a.x,gate.z-a.z)<=gate.radius)return;
  }
  if(closest(a,p,gate)<=gate.radius){
   this.lock=gate;
   this.events.push({id:gate.id,tick:p.tick,index:this.index++});
  }
 }
}
// One explicitly labelled exercise zone, MSL only. No real airspace.
export const trainingZone={name:'SIM ZONE',x:1400,z:-780,radius:280,base:1100,top:1650};
export function warning(f,zone){
 if(!zone)return 'Off';
 if(f.fix!==3||![f.x,f.z,f.east,f.north,f.altitudeM,zone.x,zone.z,zone.radius,zone.base,zone.top].every(Number.isFinite))return 'Unknown';
 const horizontal=Math.hypot(f.x-zone.x,f.z-zone.z)-zone.radius;
 const vertical=Math.max(zone.base-f.altitudeM,f.altitudeM-zone.top);
 if(vertical<=0&&horizontal<=0)return 'Inside';
 const buffer=horizontal<=1000&&vertical<=100;
 const crosses=vertical<=0&&closest(f,{x:f.x+60*f.east,z:f.z-60*f.north},zone)<=zone.radius;
 return buffer&&crosses?'Imminent':buffer||crosses?'Near':'Clear';
}
