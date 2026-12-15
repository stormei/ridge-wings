import {distance,bearing,length,clock,raceStats,Editor,Racing} from './racing.mjs';
import {nearby} from './region.mjs';
const store='RidgeWings.LX.task.v1';
const km=v=>Number.isFinite(v)?(v/1000).toFixed(2)+' km':'—';
const deg=v=>String(Math.round(v)%360).padStart(3,'0')+'°';
export const racingControls=Base=>class extends Base{
 resetFlight(){super.resetFlight();this.editor=null;this.wide=false;this.course=new Racing()}
 snapshot(){
  const e=this.editor;
  return {...super.snapshot(),wide:this.wide,sectorName:this.menu==="AIRSPACE"?nearby(this.nav,this.wide?150000:20000,this.config.sectors)[this.focus]?.a.name:null,taskIndex:this.course?.index,taskSize:this.course?.legs.length,
   draft:e?{focus:e.focus,bank:e.bank,sub:e.sub,value:e.value,view:e.view,legs:e.legs,notice:e.notice,minutes:e.minutes}:null};
 }
 action(cmd,direction=1){
  if(!this.bus||this.stage!=='run'||cmd==='volume'||cmd==='powerHold')return super.action(cmd,direction);
  if(this.menu==='AIRSPACE'){
   if(cmd==='key8'){this.wide=!this.wide;this.focus=0;return true}
   if(cmd==='page'){
    const count=nearby(this.nav,this.wide?150000:20000,this.config.sectors).length;
    this.focus=count?(this.focus+Math.sign(direction)+count)%count:0;return true;
   }
  }
  if(this.menu==='EDIT'){
   const e=this.editor,result=e.action(cmd,direction,s=>localStorage.setItem(store,s),()=>localStorage.getItem(store));
   if(result==='apply'){
    const route={legs:e.legs,title:e.title,points:e.points,minutes:e.minutes};
    this.route=route;this.course=new Racing(route.legs);this.page=0;
    this.config?.declare(route);
   }
   if(result){this.editor=null;this.close()}
   return true;
  }
  if(this.mode===2&&!this.menu){
   if(cmd==='page'&&!this.soaring.active){this.page=(this.page+Math.sign(direction)+5)%5;this.close();return true}
   if(this.labels&&!this.bank&&cmd==='key8'){
    const r=this.route??this.config?.route;
    if(!r)return false;
    this.editor=new Editor(r);this.close();this.menu='EDIT';return true;
   }
   if(this.labels&&this.bank===1&&['key2','key3'].includes(cmd)){
    this.config.followHost=false;this.course.manual(cmd==='key2'?-1:1,this.tick);this.close();return true;
   }
  }
  const prior=this.menu,accepted=super.action(cmd,direction);
  if(!prior&&this.menu==='AIRSPACE'){this.focus=0;this.wide=false}
  return accepted;
 }
};
export function drawEditor(c,s,box,text){
 const e=s.editor,list=e.legs;
 box(0,0,480,800,'#030405');
 text('Task Edit',240,82,27);
 box(8,111,464,2,'#a9adb2');
 text(km(length(list))+'   ·   Racing',15,142,21,'white',276,'left');
 text(clock(e.minutes*60),461,142,21,'white',164,'right');
 box(8,169,464,2,'#a9adb2');
 const start=Math.max(0,e.focus-6);
 if(e.view===2&&list.length){
  const xs=list.map(p=>p.x),zs=list.map(p=>p.z);
  const x=Math.min(...xs),z=Math.min(...zs),dx=Math.max(...xs)-x,dz=Math.max(...zs)-z;
  const scale=Math.min(350/(dx||1),345/(dz||1));
  box(12,190,456,465,'#e6ebdd');c.beginPath();
  list.forEach(p=>c.lineTo(240+(p.x-x-dx/2)*scale,420+(p.z-z-dz/2)*scale));
  c.strokeStyle='#a10080';c.lineWidth=3;c.stroke();
  list.forEach((p,i)=>{
   const u=240+(p.x-x-dx/2)*scale,v=420+(p.z-z-dz/2)*scale;
   c.beginPath();c.arc(u,v,p.radius*scale,0,2*Math.PI);c.strokeStyle=i===e.focus?'#f15600':'#2b5783';c.stroke();
   text(p.name,u,v-13,18,'#101722',113);
  });
 }else{
  [...list,null].slice(start,start+8).forEach((p,j)=>{
   const i=start+j,y=208+60*j,prev=list[i-1];
   if(e.focus===i)box(9,y-25,462,50,'#44484c');
   if(!p){text('+ Add point',30,y,22,'#96defa',260,'left');return}
   text(!i?'S.':i===list.length-1?'F.':i+'.',23,y,21);
   text(p.name,51,y,21,'white',176,'left');
   const info=e.view===1?Math.round(p.x)+' E   '+Math.round(-p.z)+' N':prev?deg(bearing(prev,p))+'    '+km(distance(prev,p)):'Start · exit';
   text(info,455,y,20,'#ffffff',216,'right');
  });
 }
 const p=list[e.focus];
 text(e.notice||(p?'Cylinder   '+p.radius+' m':'PAGE to select a point'),240,705,20,'#ffdd83');
 if(e.sub){
  box(16,284,448,213,'#e4eaec');box(18,286,444,209,'#101419');
  text(e.sub==='TIME'?'Task time':e.sub==='ZONE'?'Cylinder radius':'Select waypoint',240,335,24,'#b1ddfa');
  text(e.sub==='TIME'?clock(e.value*60):e.sub==='ZONE'?e.value+' m':e.points[e.value]?.name??'—',240,393,32);
  text('PAGE   ·   Change value',240,452,20);
 }
}
export function taskSummary(c,s,box,text){
 const r=raceStats(s),a=s.course,finish=a.legs.at(-1);
 box(0,0,480,800,'#050608');
 text(a.manualLeg?(a.finished!=null?'Manual route ended':'Manual leg selection'):a.finished!=null?'Task finished':a.inside?'Inside start zone':a.started==null?'Ready to start':'Task in progress',240,54,29);
 text(s.route?.title??'Local task',240,99,21,'#b9dcec');
 const rows=[['Total',km(length(a.legs))],['Remaining',km(r.left)],['Elapsed',clock(r.elapsed)],['Task speed',r.speed==null?'—':r.speed.toFixed(1)+' km/h'],['Time left',clock(r.remaining)],['Finish',finish?.name??'—'],['Finish elevation',finish?Math.round(finish.elevationM)+' m':'—'],['Passed',a.events.length+' / '+a.legs.length]];
 rows.forEach(([l,v],i)=>{
  const y=166+i*70;box(20,y-33,440,1,'#4a4b4a');text(l,26,y,21,'#cbced1',200,'left');text(v,450,y,25,'white',213,'right');
 });
}
