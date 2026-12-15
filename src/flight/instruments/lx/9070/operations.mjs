import {taskSummary} from './task-screen.mjs';
import {Racing} from './racing.mjs';
import {warning,trainingZone} from './route.mjs';
import {Soaring,describeWind} from './soaring.mjs';

const menu=[
 ['Auto thermal','enabled',[true,false]],['Switch angle','angle',[90,180,270,360]],['Thermal width · km','width',[.5,1,2]],
 ['Arrival reserve · m','reserve',[0,100,200,300]],['Practice zone','zone',[false,true]]
];
const value=v=>typeof v==='boolean'?(v?'On':'Off'):String(v);
const fmt=(n,s='',d=0)=>Number.isFinite(n)?n.toFixed(d)+s:'—';
const cycle=(i,d,length)=>(i+Math.sign(d||1)+length)%length;
export class FlightStats {
 constructor(){this.logs=[];this.air=null}
 sample(f){
  if(!f.airborne){
   if(this.air){this.logs.unshift(this.air);this.logs.length=Math.min(10,this.logs.length);this.air=null}
   return;
  }
  const a=this.air??={start:f.tick,seconds:0,distance:0,prev:null};
  a.seconds=(f.tick-a.start)/120;
  if(![2,3].includes(f.fix)||![f.x,f.z].every(Number.isFinite)){a.prev=null;return}
  if(a.prev&&f.tick>a.prev.tick&&f.tick-a.prev.tick<=120)a.distance+=Math.hypot(f.x-a.prev.x,f.z-a.prev.z);
  a.prev={tick:f.tick,x:f.x,z:f.z};
 }
}
export const operational=Base=>class extends Base{
 reset(){super.reset();this.resetFlight()}
 resetFlight(){
  this.soaring=new Soaring();this.stats=new FlightStats();
  this.configEdit=null;this.near=[];this.route=null;this.byDistance=false;
 }
 stop(){super.stop();this.resetFlight()}
 get list(){
  if(this.mode===0)return this.frame.airports??[];
  if(this.mode===1)return this.frame.points??this.frame.taskPoints??[];
  return [];
 }
 get target(){
  return this.mode===2?this.course.legs[this.course.index]:super.target;
 }
 sample(f){
  super.sample(f);
  if(!this.bus||this.stage!=='run')return;
  const config=this.config;
  this.soaring.sample(f,config?.thermal);
  this.stats.sample(f);
  if(config.route!==this.route){this.route=config.route;this.course=new Racing(this.route?.legs)}
  if(config.followHost){
   while(this.course.index<f.hostIndex&&this.course.index<this.course.legs.length){
    const index=this.course.index++;
    this.course.started??=f.tick;
    this.course.events.push({index,tick:f.tick,id:this.course.legs[index].id});
   }
  }else this.course.sample(f);
 }
 action(cmd,dir=1){
  if(this.stage!=='run'||!this.bus||this.menu)return super.action(cmd,dir);
  if(this.mode===4&&this.configEdit!=null){
   const [,k,options]=menu[this.page];
   if(cmd==='page')this.configEdit=cycle(this.configEdit,dir,options.length);
   else if(cmd==='key1'||cmd==='key8'){
    if(cmd==='key1')this.config?.configure(k,options[this.configEdit]);
    this.configEdit=null;this.close();
   }else return false;
   return true;
  }
  if(this.soaring.active&&this.mode<=2&&['page','zoom'].includes(cmd)){
   this.soaring.exit();this.close();return true;
  }
  if(cmd==='page'&&this.mode>=2){
   const count=[0,0,2,2,menu.length,4,Math.max(1,this.near.length)][this.mode];
   this.page=cycle(this.page,dir,count);return true;
  }
  if(this.mode===2&&cmd==='zoom'){
   this.range=Math.max(1,Math.min(200,(this.config?.manualRange(this)??this.range)*2**(-dir/4)));return true;
  }
  if(this.labels&&!this.bank){
   if(this.mode===4&&cmd==='key1'){
    const [,key,opts]=menu[this.page];
    this.configEdit=Math.max(0,opts.indexOf(this.config?.thermal[key]));this.close();return true;
   }
   if(this.mode===6&&cmd==='key3'){this.byDistance=!this.byDistance;this.page=0;this.close();return true}
   if(this.mode===6&&cmd==='key1'&&this.near[this.page]){
    this.selected[0]=this.near[this.page].p.id;this.mode=this.page=0;this.close();return true;
   }
  }
  return super.action(cmd,dir);
 }
};
export function overlay(c,s,config){
 const {mode,page,frame:f,nav:n,course,soaring}=s;
 if(mode<2)return false;
 if(mode===2&&soaring.active)return false;
 if(mode===2&&(page===4||course.finished!=null)){
  c.save();
  taskSummary(c,s,(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)},(v,x,y,size,color='#fff',width=450,align='center')=>{
   c.fillStyle=color;c.font='bold '+size+'px Arial';c.textAlign=align;c.textBaseline='middle';c.fillText(v,x,y,width);
  });
  c.restore();return true;
 }
 if(mode===2&&page<4&&s.target&&n.fix)return false;
 const text=(v,x,y,size=22,color='#fff',width=420,align='left')=>{
  c.font='bold '+size+'px Arial';c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(String(v),x,y,width);
 };
 c.save();c.fillStyle='#0e2432';c.fillRect(0,0,480,800);
 const title=(name,detail)=>{
  text(name,22,47,28,'#93e2ee',430);text(detail,22,88,19,'#cedde2');
 };
 function row(i,label,val,highlight=false){
  const y=128+65*i;
  c.fillStyle=highlight?'#ffdf79':'#1b394c';c.fillRect(15,y,450,59);
  text(label,29,y+30,21,highlight?'#172837':'#c0e1ea',220);
  text(val,450,y+30,23,highlight?'#172837':'#fff',186,'right');
 }
 if(mode===3){
  const a=s.stats.air;
  if(!a){
   title('Logbook','Current session only');
   s.stats.logs.forEach((l,i)=>row(i,'Flight '+(s.stats.logs.length-i),fmt(l.seconds,' s')));
  }else if(!page){
   title('Flight statistics','Airborne    1 / 2');
   row(0,'Elapsed',fmt(a.seconds,' s'));row(1,'Distance',fmt(a.distance/1000,' km',2));
   row(2,'Altitude',fmt(n.msl,' m'));row(3,'Gates crossed',course.events.length);
   row(4,'Last climbs',fmt(soaring.mean,' m/s',2));row(5,'Ground speed',fmt(n.gs==null?null:n.gs*3.6,' km/h'));
  }else{
   title('Thermal history','Latest four    2 / 2');
   soaring.climbs.forEach((t,i)=>row(i,(t.dir>0?'Right':'Left')+'   '+fmt(t.gain,' m'),fmt(t.mean,' m/s',2)));
   row(5,'Average',fmt(soaring.mean,' m/s',2),true);
  }
 }else if(mode===4){
  title('Setup',s.configEdit==null?'PAGE selects    ·    Key 1 edits':'PAGE changes    ·    1 saves    ·    8 cancels');
  menu.forEach(([name,key,opts],i)=>row(i,name,value(i===page&&s.configEdit!=null?opts[s.configEdit]:config.thermal[key]),i===page));
 }else if(mode===5){
  title(['GPS status','Position report','Satellite sky view','Network status'][page],'Information    '+(page+1)+' / 4');
  const lines=[
   [['Fix',n.fix?n.fix+'D':'Lost'],['MSL',fmt(n.msl,' m')],['AGL',fmt(n.agl,' m')],['Track',fmt(n.track,'°')],['FLARM','Unavailable']],
   [['Latitude',fmt(n.lat,'°',5)],['Longitude',fmt(n.lon,'°',5)],['CAS',fmt(n.cas,' kt')],['TAS',fmt(n.tas,' kt')],['Wind',describeWind(config.wind)]],
   [['Satellites',n.fix?fmt(f.satellites):'—'],['Sky positions','Unavailable']],
   [['Local terrain',f.origin?.icao??'Demo'],['Device network','Unavailable'],['Cloud','Unavailable']]
  ][page];
  lines.forEach(([k,v],i)=>row(i,k,v));
 }else if(mode===6){
  title('Near   /   landables',s.byDistance?'By distance    ·    Key 1 GOTO':'By arrival margin    ·    Key 1 GOTO');
  const offset=Math.max(0,page-6);
  if(!s.near.length)row(0,'No position or sites','—');
  s.near.slice(offset,offset+8).forEach(({p,g,distance},i)=>row(i,p.name,fmt(distance/1000,' km',1)+'   '+fmt(g?.margin,' m'),i+offset===page));
 }else{
  title('Task',!n.fix?'Position unavailable':course.legs.length?(course.index===course.legs.length?'Finished':'Active leg '+(course.index+1)+' / '+course.legs.length):'No active task');
  const offset=Math.max(0,course.index-5);
  course.legs.slice(offset,offset+8).forEach((p,i)=>row(i,p.name,i+offset<course.index?'Passed':n.fix?fmt(Math.hypot(p.x-f.x,p.z-f.z)/1000,' km',2):'—',i+offset===course.index));
 }
 text(mode===6?'PAGE   Select    /    Key 3   Sort':'PAGE   Navigate    /    MODE   Switch',240,756,19,'#94d9e7',430,'center');
 c.restore();return true;
}
export function airspace(s,config){
 const status=warning(s.nav.fix?s.frame:{fix:0},config.thermal.zone?trainingZone:null);
 config.zoneStatus=status;
 return status;
}
