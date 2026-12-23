import {Course,closest} from './route.mjs';
import {finalGlide} from './final-glide.mjs';
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const bearing=(a,b)=>(Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI+360)%360;
export const length=points=>points.slice(1).reduce((sum,p,i)=>sum+distance(p,points[i]),0);
export class Racing extends Course{
 constructor(points){super(points);this.inside=false;this.started=null;this.finished=null}
 sample(p){
  if(!p.airborne||![2,3].includes(p.fix)||![p.x,p.z,p.tick].every(Number.isFinite)){
   this.last=null;this.inside=false;return;
  }
  if(this.last&&p.tick<=this.last.tick)return;
  if(this.index===0&&this.legs.length){
   const start=this.legs[0],inside=distance(start,p)<=start.radius;
   const continuous=this.last&&p.tick-this.last.tick<=120;
   const through=continuous&&closest(this.last,p,start)<start.radius;
   if(!inside&&continuous&&(this.inside||through)){
    this.started=p.tick;this.events.push({id:start.id,tick:p.tick,index:this.index++});
   }
   this.inside=inside;this.last={x:p.x,z:p.z,tick:p.tick};return;
  }
  super.sample(p);
  if(this.legs.length&&this.index===this.legs.length)this.finished??=p.tick;
 }
 manual(delta,tick){
  if(!this.legs.length)return;
  const next=Math.max(0,Math.min(this.index+delta,this.legs.length-1));
  if(next===this.index||this.finished!=null&&delta>0)return;
  this.index=next;this.manualLeg=next>0;
  this.events=this.events.filter(e=>e.index<this.index);
  this.finished=this.last=this.lock=null;this.inside=false;
  if(!this.index)this.started=null;
  else if(this.started==null)this.started=tick;
 }
}
export function taskGlide(polar,f,legs,mc,reserve,height,regional=false){
 if(!legs.length||!Number.isFinite(f.altitudeM))return null;
 let from=f,total=0,time=0,loss=0,zero=0,min=null,at=null,gap=false,hit=null;
 const segments=[];
 for(const target of legs){
  if(distance(from,target)<1){from={...from,x:target.x,z:target.z};continue}
  const part=finalGlide(polar,from,target,mc,reserve,height,regional);
  if(!part)return null;
  if(part.min!=null&&(min==null||part.min<min)){min=part.min;at=total+part.at}
  if(!hit&&part.conflict!=null)hit={x:from.x+(target.x-from.x)*part.conflict,z:from.z+(target.z-from.z)*part.conflict};
  segments.push({from,target,start:total,end:total+part.distance,part});
  zero+=from.altitudeM-part.zeroArrival;total+=part.distance;loss+=part.loss;time+=part.seconds;gap||=part.gap;
  from={...from,x:target.x,z:target.z,altitudeM:part.arrival};
 }
 if(!segments.length)return null;
 const end=legs.at(-1),available=f.altitudeM-end.elevationM-reserve;
 const margin=available-loss,arrival=f.altitudeM-loss;
 return {...segments[0].part,distance:total,loss,seconds:time,arrival,above:arrival-end.elevationM,margin,required:loss+end.elevationM+reserve,
  zeroArrival:f.altitudeM-zero,reqE:available>0?total/available:null,chevrons:Math.sign(margin)*Math.min(6,Math.round(Math.abs(margin)/50)),
  status:hit?'Terrain conflict':margin<0?'Below reserve':gap?'Coverage gap':'Reachable',min,at,gap,hit,conflict:null,segments};
}
export function taskSection(g,height){
 if(!g?.segments)return null;
 const heights=Array.from({length:401},(_,i)=>{
  const d=i*g.distance/400;
  const {from,target,start,end}=g.segments.find(p=>d<=p.end)??g.segments.at(-1);
  const u=(d-start)/(end-start);
  const h=height(from.x+(target.x-from.x)*u,from.z+(target.z-from.z)*u);
  return Number.isFinite(h)?h:null;
 });
 return {heights,distance:g.distance};
}
export function raceStats(s){
 const {started,finished,legs,index}=s.course;
 const elapsed=started==null?0:Math.max(0,((finished??s.tick)-started)/120);
 const left=s.nav.fix?length([s.frame,...legs.slice(index)]):null;
 const remaining=s.route?.minutes?s.route.minutes*60-elapsed:null;
 const speed=!s.course.manualLeg&&elapsed&&left!=null?3.6*Math.max(0,length(legs)-left)/elapsed:null;
 return {elapsed,left,remaining,speed,required:remaining>0&&left!=null?3.6*left/remaining:null};
}
export function clock(seconds){
 if(!Number.isFinite(seconds))return '—';
 const n=Math.floor(Math.abs(seconds));
 return (seconds<0?'−':'')+[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
}
const keys=[
 ['VIEW','LOAD','OPTIONS','MORE>>','CANCEL','ZONE','OK','EDIT'],
 ['CLEAR','MOVE UP','DEL PNT','MORE>>','INVERT','INS PNT','STARTS','SAVE'],
 ['','','','MORE>>','','','','MOVE DN']
];
export function editKeys(e){
 return e.sub?['','','','','CANCEL','','OK','']:keys[e.bank];
}
function valid(legs){
 return legs.length>=2&&legs.length<=30&&legs.every((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.elevationM)&&
  Number.isFinite(p.radius)&&p.radius>=100&&p.radius<=5000&&(!i||distance(p,legs[i-1])>p.radius+legs[i-1].radius));
}
export class Editor{
 constructor(route){
  this.points=route.points;this.legs=route.legs.map(p=>({...p}));
  this.minutes=route.minutes??0;this.title=route.title;
  this.focus=0;this.bank=0;this.view=0;this.sub='';this.notice='';
 }
 action(cmd,dir,save,load){
  const d=Math.sign(dir)||1,wrap=(i,n)=>(i+d+n)%n;
  const item=this.legs[this.focus],i=this.focus;
  this.notice='';
  if(this.sub){
   const mode=this.sub;
   if(cmd==='page'){
    if(mode==='ZONE')this.value=Math.max(100,Math.min(5000,this.value+100*d));
    else if(mode==='TIME')this.value=Math.max(0,Math.min(720,this.value+5*d));
    else this.value=wrap(this.value,this.points.length);
   }else if(cmd==='key5')this.sub='';
   else if(cmd==='key7'){
    if(mode==='ZONE')item.radius=this.value;
    else if(mode==='TIME')this.minutes=this.value;
    else this.legs.splice(i,mode==='INSERT'?0:1,{...this.points[this.value],radius:mode==='INSERT'?200:item?.radius??200});
    this.sub='';
   }
   return;
  }
  if(cmd==='page'){this.focus=wrap(i,this.legs.length+1);return}
  const key=editKeys(this)[Number(cmd.slice(3))-1];
  switch(key){
   case 'MORE>>':this.bank=(this.bank+1)%3;break;
   case 'VIEW':this.view=(this.view+1)%3;break;
   case 'CANCEL':return 'cancel';
   case 'OPTIONS':this.sub='TIME';this.value=this.minutes;break;
   case 'EDIT':case 'INS PNT':
    if((!item||key==='INS PNT')&&this.legs.length>=30){this.notice='30 point limit';break}
    this.sub=key==='EDIT'?'POINT':'INSERT';this.value=Math.max(0,this.points.findIndex(p=>p.id===item?.id));break;
   case 'ZONE':if(item){this.sub='ZONE';this.value=item.radius}break;
   case 'CLEAR':this.legs=[];this.focus=0;break;
   case 'DEL PNT':this.legs.splice(i,1);break;
   case 'INVERT':this.legs.reverse();this.focus=0;break;
   case 'MOVE UP':case 'MOVE DN':{
    const j=i+(key==='MOVE UP'?-1:1);
    if(item&&this.legs[j]){this.legs.splice(i,1);this.legs.splice(j,0,item);this.focus=j}
    break;
   }
   case 'OK':case 'SAVE':
    if(!valid(this.legs)){this.notice='Need 2–30 separate cylinders';break}
    if(key==='OK')return 'apply';
    try{save(JSON.stringify({ids:this.legs.map(p=>[p.id,p.name,p.radius]),minutes:this.minutes}));this.notice='Saved locally'}
    catch{this.notice='Storage unavailable'}break;
   case 'LOAD':
    try{
     const {ids,minutes}=JSON.parse(load());
     const legs=ids.map(([id,name,radius])=>({...this.points.find(p=>p.id===id&&p.name===name),radius}));
     if(!valid(legs)||!Number.isInteger(minutes)||minutes<0||minutes>720)throw Error();
     this.legs=legs;this.minutes=minutes;this.focus=0;this.notice='Loaded draft';
    }catch{this.notice='No matching saved task'}break;
   case 'STARTS':this.notice='Multiple starts unavailable';break;
  }
 }
}
