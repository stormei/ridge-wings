import {drawRegion} from './region.mjs';
import {drawEditor} from './task-screen.mjs';
import {editKeys} from './racing.mjs';
import {trainingZone} from './route.mjs';
import {describeWind} from './soaring.mjs';
import {optimum} from './final-glide.mjs';
const limit=(n,a,b)=>Math.min(b,Math.max(a,n));
const orientations=['North up','Track up','Goal up'];
const pages=[
 ['AIRSPACE','FLARM','MARK','MORE>>','MAP','WIND','MC/BAL','SELECT'],
 ['PAN','STYLE','TEAM','MORE>>','OFF','SEND','EVENT','ROT.FAI'],
 ['','','','MORE>>','','','','NIGHT']
];
export function labels(s){
 if(s.menu==='EDIT')return editKeys(s.editor);
 if(s.menu==='AIRSPACE')return ['','','','','CLOSE','','',s.wide?'LOCAL':'REGION'];
 if(s.menu==='PAN')return ['','','','','CLOSE','','','INFO'];
 if(s.mode>2){
  if(s.configEdit!=null)return ['SAVE','','','','','','','CANCEL'];
  if(s.menu)return [s.menu==='MC'?'CLOSE':'OK','','','','','','','CANCEL'];
  if(!s.labels)return [];
  return [s.bank?'':s.mode===6?'GOTO':s.mode===4?'SELECT':'',s.bank?'':'MC',!s.bank&&s.mode===6?'SORT':'','OFF','','','','MORE'];
 }
 if(s.menu==='MC'){
  const avg=s.soaring.mean;
  return ['','','','','CLOSE',s.tab===1?'EMPTY':s.tab===2?'CLEAN':'',
   s.tab===0&&avg!=null?avg.toFixed(1)+' m/s':'',['BAL','BUGS','MC'][s.tab]];
 }
 if(['MAP','WIND','AIRSPACE'].includes(s.menu))return ['','','','','CLOSE','','',''];
 if(s.menu)return [s.menu==='SELECT'?'OK':'YES','','','','','','','CANCEL'];
 if(!s.labels)return [];

 if(s.mode===2&&s.bank===0)return [...pages[0].slice(0,7),'EDIT'];
 if(s.mode===2&&s.bank===1)return ['PAN','PREV','NEXT','MORE>>','OFF','','',''];
 return pages[s.bank];
}
// Approximate only the instrument polar. Never change the aircraft mass or flight model.
export function adjusted(rows,mass,water,bugs){
 if(!water&&!bugs)return rows;
 const scale=Math.sqrt((mass+water)/mass)*(1+bugs/200);
 return rows.map(([cas,v,sink,flap])=>[cas*scale,v*scale,sink*scale/(1-bugs/100),flap])
  .filter(([v])=>v<=rows.at(-1)[0]);
}
export const withKeys=Base=>class extends Base{
 stop(){super.stop();this.pan=null}
 reset(){super.reset();this.water=0;this.bugs=0;this.tab=0;this.night=false;this.pan=null}
 snapshot(){return {...super.snapshot(),water:this.water,bugs:this.bugs,night:this.night,pan:this.pan?{...this.pan}:null,tab:this.tab,editMC:this.menu==='MC'?this.edit:null,goalUp:!!this.goalUp}}
 commit(){
  if(this.menu==='MC'&&this.mode<=2){this.bugs=this.dirt;this.water=this.load}
  super.commit();
 }
 action(cmd,dir=1){
  if(cmd==='powerHold'&&this.bus&&this.stage!=='off'){this.stop();return true}
  if(!this.bus||this.stage!=='run'||this.mode>2)return super.action(cmd,dir);
  const delta=Math.sign(dir)||1;
  if(cmd==='volume')return super.action(cmd,dir);
  if(this.menu==='PAN'){
   const p=this.pan;
   const step=p.range*80*delta;
   const a=p.angle*Math.PI/180;
   if(cmd==='key5'){this.pan=null;this.close()}
   else if(cmd==='key8')p.info=(p.info+1)%3;
   else if(cmd==='zoom')p.range=limit(p.range*2**(-delta/4),1,200);
   else if(cmd==='mode'){p.x+=step*Math.cos(a);p.z+=step*Math.sin(a)}
   else if(cmd==='page'){p.x-=step*Math.sin(a);p.z+=step*Math.cos(a)}
   else return false;
   return true;
  }
  if(this.menu==='MC'){
   if(cmd==='key5'){this.commit();return true}
   if(cmd==='key8')this.tab=(this.tab+1)%3;
   else if(cmd==='key6'&&this.tab===1)this.load=0;
   else if(cmd==='key6'&&this.tab===2)this.dirt=0;
   else if(cmd==='key7'&&!this.tab&&this.soaring.mean!=null)this.edit=limit(Math.round(this.soaring.mean*10)/10,0,5);
   else if(cmd==='page'&&this.tab===1)this.load=limit(this.load+delta*5,0,100);
   else if(cmd==='page'&&this.tab===2)this.dirt=limit(this.dirt+delta,0,30);
   else if(cmd==='page'||cmd==='volume')return super.action(cmd,dir);
   else return false;
   this.deadline=this.tick+1200;return true;
  }
  if(['MAP','WIND','AIRSPACE'].includes(this.menu)){
   if(cmd==='key5'){this.close();return true}
   if(cmd==='page'&&this.menu==='MAP'){
    const next=((this.goalUp?2:this.northUp?0:1)+delta+3)%3;
    this.goalUp=next===2;this.northUp=next===0;return true;
   }
   if(cmd==='page'&&this.menu==='WIND'){
    this.focus=limit(this.focus+delta,0,Math.max(0,this.soaring.layers.size-5));return true;
   }
   return false;
  }
  if(this.menu||!/^key[1-8]$/.test(cmd)||!this.labels)return super.action(cmd,dir);
  const label=labels(this)[Number(cmd.slice(3))-1];
  this.deadline=this.tick+600;
  if(label==='MORE>>'){this.bank=(this.bank+1)%3;return true}
  if(label==='NIGHT'){this.night=!this.night;this.close();return true}
  if(label==='PAN'&&this.nav.fix){
   this.pan={x:this.frame.x,z:this.frame.z,range:this.displayWidth??this.range,
    angle:this.goalUp?this.nav.bearing??0:this.rotation,info:0};
   this.menu='PAN';
  }else if(label==='MC/BAL'){
   this.menu='MC';this.tab=0;this.edit=this.mc;this.load=this.water;this.dirt=this.bugs;
   this.deadline=this.tick+1200;
  }else if(label==='SELECT'&&this.list.length){
   this.menu='SELECT';this.focus=Math.max(0,this.list.indexOf(this.target));
  }else if(['MAP','WIND','AIRSPACE','OFF'].includes(label))this.menu=label;
  else if(label){
   this.toast=label+(label==='SELECT'?' · No entries':' · Unavailable');this.until=this.tick+240;this.close();return true;
  }else return false;
  this.labels=false;this.bank=0;return true;
 }
};
export function drawKeys(c,s,box,text){
 if(s.mode>2)return false;
 if(s.night)box(0,0,480,800,'#02041573');
 const keys=labels(s);
 if(!keys.length)return false;
 const cfg=s.config;
 if(s.menu==='EDIT')drawEditor(c,s,box,text);
 else if(s.menu==='AIRSPACE')drawRegion(c,s,box,text);
 else if(s.menu==='MC'){
  const n=s.tab,rows=s.polar,perf=rows&&optimum(adjusted(rows,s.mass,s.load,s.dirt),s.edit,0,0);
  box(0,570,480,230,'#10202d');
  text(['MacCready','Ballast','Bugs'][n],460,605,24,'#b4ecff',230,'right');
  text([s.edit.toFixed(1)+' m/s',s.load+' L',s.dirt+' %'][n],460,663,46,'#ffffff',205,'right');
  text(perf?'E '+perf.ratio.toFixed(1)+' at '+Math.round(perf.cas)+' km/h':'—',16,615,20,'#fff',221,'left');
  text(s.mass?(s.mass+s.load)+' kg · '+s.dirt+'% bugs':'—',16,659,20,'#fff',218,'left');
  text('PAGE to adjust   ·   Glide estimate only',240,719,19,'#b4ecff');
 }else if(s.menu==='PAN'){
  const p=s.pan;
  if(s.nav.fix){
   box(217,384,46,4,'#006cff');box(238,363,4,46,'#006cff');
   const points=[...(s.frame.airports??[]),...(s.frame.points??s.frame.taskPoints??[])];
   const distance=q=>Math.hypot(q.x-p.x,q.z-p.z);
   const nearest=points.sort((a,b)=>distance(a)-distance(b))[0];
   const ground=cfg?.provider?.height(p.x,p.z);
   const zone=Math.hypot(p.x-trainingZone.x,p.z-trainingZone.z)<=trainingZone.radius;
   const info=[Math.round(p.x)+' E   '+Math.round(-p.z)+' N · '+(Number.isFinite(ground)?Math.round(ground)+' m MSL':'No terrain'),
    nearest?nearest.name+' · '+Math.round(distance(nearest))+' m':'No points',
    cfg?.thermal?.zone&&zone?'SIM ZONE · 1100–1650 m':'Outside practice zone'];
   box(10,59,460,54);text(info[p.info],240,86,22);
  }
 }else if(['MAP','WIND'].includes(s.menu)){
  box(14,197,452,390,'#0f2434f7');text(s.menu,240,241,30,'#b4ecff');
  if(s.menu==='MAP'){
   orientations.forEach((v,i)=>{const y=311+i*64,sel=(s.goalUp?2:s.northUp?0:1)===i;
    if(sel)box(38,y-26,404,52,'#ffdf79');text(v,240,y,26,sel?'#102435':'#fff')});
   text('PAGE to change orientation',240,534,20);
  }else if(s.menu==='WIND'){
   text(describeWind(cfg?.wind??s.soaring.wind),240,293,27);
   const bands=[...s.soaring.layers].sort(([a],[b])=>b-a).slice(s.focus,s.focus+5);
   bands.forEach(([k,v],i)=>text(k*300+'–'+(k+1)*300+' m     '+describeWind(v),240,357+45*i,21));
  }
 }else if(s.menu)return false;
 if(s.menu!=='MC')box(0,750,480,50,'#10202d');
 keys.forEach((label,i)=>{
  if(!label)return;
  const x=i%4*120,y=i<4?1:751;
  box(x+2,y,116,48,'#fffef6');text(label,x+60,y+25,21,'#111c25',111);
 });
 return true;
}
