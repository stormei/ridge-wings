// Simulation policy, not firmware. Local x east, z south (m), true angles,
// velocity m/s, altitude m MSL, speed inputs kt, clock 120 ticks/s.
export const modes=['APT','WPT','TSK','STAT','SETUP','INFO','NEAR'];
export const wrap=a=>(a%360+360)%360;
const finite=Number.isFinite,valid=p=>p&&finite(p.x)&&finite(p.z);
export function solve(f,t,now){
 const fresh=now>=f.tick&&now-f.tick<=120;
 const fix=fresh&&valid(f)&&[2,3].includes(f.fix)?f.fix:0;
 const bars=fix?Math.min(6,Math.max(0,Math.trunc(f.satellites||0))):0;
 const gs=fix&&finite(f.east)&&finite(f.north)?Math.hypot(f.east,f.north):null;
 const track=gs>=.5?wrap(Math.atan2(f.east,f.north)*180/Math.PI):null;
 const heading=fresh&&finite(f.headingDeg)?wrap(f.headingDeg):null;
 const distance=fix&&valid(t)?Math.hypot(t.x-f.x,t.z-f.z):null;
 const bearing=distance>1?wrap(Math.atan2(t.x-f.x,f.z-t.z)*180/Math.PI):null;
 const closure=bearing!=null&&gs!=null?((t.x-f.x)*f.east+(f.z-t.z)*f.north)/distance:null;
 const anchor=f.origin;
 const geo=fix&&finite(anchor?.lat)&&finite(anchor?.lon)&&Math.abs(anchor.lat)<89?
  {lat:anchor.lat-f.z/111320,lon:anchor.lon+f.x/(111320*Math.cos(anchor.lat*Math.PI/180))}:{};
 const read=k=>fresh&&finite(f[k])?f[k]:null,msl=read('altitudeM'),ground=read('groundMsl');
 return {...geo,fix,bars,gs,track,heading,distance,bearing,ete:closure>1e-9?Math.round(distance/closure):null,
  cas:read('speedKts'),tas:read('tasKts'),msl,gps:fix===3?read('gpsM'):null,pressure:read('pressureM'),
  agl:fix&&msl!=null&&ground!=null?msl-ground:null,x:fix?f.x:null,z:fix?f.z:null};
}
export function project(x,z,km,rotation){
 const a=rotation*Math.PI/180,k=.48/km;
 return [240+k*(x*Math.cos(a)+z*Math.sin(a)),422+k*(z*Math.cos(a)-x*Math.sin(a))];
}
export class Computer{
 constructor({cold=false,onMacCready}={}){
  this.cold=cold;this.onMacCready=onMacCready;this.reset();
 }
 reset(){
  Object.assign(this,{bus:true,stage:this.cold?'off':'run',tick:0,mode:0,page:0,volume:50,range:8,mc:1,
   menu:'',labels:false,bank:0,focus:0,profileIndex:0,elevation:null,northUp:true,selected:{},frame:{},history:[],toast:'',until:0});
 }
 get powered(){return this.bus}
 set powered(value){this.bus=!!value;if(!value)this.stop()}
 stop(){this.stage='off';this.close();this.toast='';this.history=[]}
 close(){this.menu='';this.labels=false;this.bank=0;this.focus=0}
 get list(){return this.mode===0?this.frame.airports??[]:this.mode===1?this.frame.taskPoints??[]:[]}
 get target(){const a=this.list;return a.find((p,i)=>(p.id??i)===this.selected[this.mode])??a[0]}
 get nav(){return solve(this.frame,this.target,this.tick)}
 get rotation(){return this.northUp?0:this.nav.track??0}
 snapshot(){return {tick:this.tick,stage:this.stage,mode:modes[this.mode],page:this.page,menu:this.menu,labels:this.labels,bank:this.bank,
  focus:this.focus,elevation:this.elevation,profile:this.profileIndex,volume:this.volume,range:this.range,northUp:this.northUp,mc:this.mc,target:this.target?.name,id:this.target?.id,...this.nav}}
 advance(tick){
  this.tick=tick;
  if(!this.bus)return;
  if(['loader','kernel','filesystem','version'].includes(this.stage)){
   const i=Math.floor((tick-this.start)/300);
   this.stage=['loader','kernel','filesystem','version'][i]??(this.frame.airborne?'run':'profile');
  }
  if(this.menu==='MC'&&tick>=this.deadline)this.commit();
  else if(this.labels&&tick>=this.deadline)this.close();
  if(tick>=this.until)this.toast='';
 }
 sample(f){
  if(f.tick<this.tick){const bus=this.bus;this.reset();this.powered=bus}
  this.frame=f;
  if(this.menu!=='MC'&&Number.isFinite(f.macCready))this.mc=f.macCready;
  if(this.menu==='SELECT'&&this.focus>=this.list.length)this.close();
  this.advance(f.tick);
  if(this.stage==='run'&&f.fix>=2&&valid(f)&&(!this.history.length||f.tick-this.history.at(-1).tick>=120)){
   this.history.push({airborne:f.airborne,altitudeM:f.altitudeM,x:f.x,z:f.z,tick:f.tick});if(this.history.length>300)this.history.shift();
  }
 }
 commit(){const changed=this.mc!==this.edit;this.mc=this.edit;this.close();if(changed)this.onMacCready?.(this.mc)}
 action(cmd,dir=1){
  if(!this.bus)return false;
  const d=Math.sign(dir)||1,ok=cmd==='key1',cancel=cmd==='key8';
  if(this.stage==='off'){
   if(cmd!=='key4')return false;
   this.mode=this.page=0;this.start=this.tick;this.stage='loader';return true;
  }
  if(this.stage!=='run'){
   if(this.stage==='profile'&&cmd==='page')this.profileIndex=1-this.profileIndex;
   else if(this.stage==='profile'&&ok){this.stage='elevation';this.elevation=this.frame.mapGeography?.elevationM??null}
   else if(this.stage==='elevation'&&cmd==='page'&&this.elevation!=null)this.elevation+=d;
   else if(this.stage==='elevation'&&ok)this.stage='run';
   else return false;
   return true;
  }
  if(cmd==='volume'){this.volume=Math.min(100,Math.max(0,this.volume+d));this.toast='VOL  '+this.volume;this.until=this.tick+180;return true}
  if(this.menu){
   if(this.menu==='MC'){
    if(cmd==='page'){this.edit=Math.min(5,Math.max(0,Math.round(this.edit*10+d)/10));this.deadline=this.tick+1200;return true}
    if(ok){this.commit();return true}
   }
   if(this.menu==='SELECT'&&this.list.length){
    if(cmd==='page'){this.focus=(this.focus+d+this.list.length)%this.list.length;return true}
    if(ok){this.selected[this.mode]=this.list[this.focus].id??this.focus;this.close();return true}
   }
   if(this.menu==='OFF'&&ok){this.stop();return true}
   if(cancel){this.close();return true}
   return false;
  }
  if(cmd==='mode'){this.mode=(this.mode+d+7)%7;this.page=0;this.close();return true}
  if(cmd==='zoom'&&this.mode<2){this.range=this.config?.manualRange(this)??this.range;this.range=Math.max(1,Math.min(200,this.range*2**(-d/4)));return true}
  if(cmd==='page'&&this.mode<2){this.page=this.mode?1-this.page:(this.page+d+3)%3;return true}
  if(!/^key[1-8]$/.test(cmd))return false;
  this.deadline=this.tick+600;
  if(!this.labels){this.labels=true;return true}
  if(cancel){this.bank=1-this.bank;return true}
  if(cmd==='key4')this.menu='OFF';
  else if(this.bank&&ok&&this.mode<2){this.page=this.mode?1-this.page:(this.page+1)%3;this.close();return true}
  else if(!this.bank&&ok&&this.list.length){this.menu='SELECT';this.focus=this.list.indexOf(this.target)}
  else if(!this.bank&&cmd==='key2'){this.menu='MC';this.edit=this.mc;this.deadline=this.tick+1200}
  else if(!this.bank&&cmd==='key3'&&this.mode<2){this.goalUp=false;this.northUp=!this.northUp;this.close();return true}
  else return false;
  this.labels=false;return true;
 }
}
