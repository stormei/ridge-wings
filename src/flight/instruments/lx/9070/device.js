// One computer per cockpit. All positions are local metres east/south, heights MSL.
import {Computer} from './computer.js';
import {render} from './surface.js';
import {operational,overlay,airspace} from './operations.mjs';
import {withKeys,adjusted} from './mouse-keys.mjs';
import {racingControls} from './task-screen.mjs';
import {projectSectors,warningFor} from './region.mjs';
import {chart} from './chart.mjs';
import {finalGlide} from './final-glide.mjs';
import {taskGlide} from './racing.mjs';
import {parseCup,exampleCup} from './route.mjs';
import {sampleBjorliDtm10,isBjorliDtm10Ready} from '../../../../scenery/bjorli/bjorli-dtm10.js';
import {sampleBjorliDtm1} from '../../../../scenery/bjorli/bjorli-dtm1.js';

function bjorliHeight(x,z){
 const coarse=sampleBjorliDtm10(x,z);
 return coarse==null?null:sampleBjorliDtm1(x,z,coarse);
}
class Display {
 version=0;
 thermal={enabled:true,angle:180,width:1,zone:false,reserve:100};
 auto=true;
 labels=20;
 palette='low';
 offset=0;
 shadows=true;
 terrain=true;
 roads=true;
 water=true;
 track=true;
 path=true;
 sectors=[];
 configure(key,value){this.thermal[key]=value;this.version++}
 manualRange(device){
  this.auto=false;
  return device.displayWidth??device.range;
 }
 declare(route){
  this.route=route;
  this.followHost=false;
  this.version++;
 }
 load(frame){
  const {origin,hostTask}=frame;
  const enlb=origin?.icao==='ENLB',regional=enlb?frame.lxRelief:null;
  const local=enlb&&isBjorliDtm10Ready(),bjorli=!!(local||regional);
  const fallback=frame.height??(enlb?null:frame.mapTerrain)??unknown;
  if(this.provider?.regional!==regional||this.provider?.local!==local||this.provider?.fallback!==fallback){
   const remote=regional?.height??fallback;
   const height=local?(x,z)=>bjorliHeight(x,z)??remote(x,z):remote;
   this.provider={height,regional,local,fallback};
   this.map?.dispose?.();
   this.map=null;
   this.version++;
  }
  const {height}=this.provider;
  const field=origin?.icao??frame.airportCode??'HOME';
  if(this.field!==field||this.bjorli!==bjorli||this.lat!==origin?.lat||this.lon!==origin?.lon){
   if(this.lat!==origin?.lat||this.lon!==origin?.lon)this.route=null;
   this.lat=origin?.lat;this.lon=origin?.lon;
   this.bjorli=bjorli;
   this.field=field;
   this.sectors=Number.isFinite(origin?.lat)&&Number.isFinite(origin?.lon)?projectSectors(origin):[];
   this.airports=frame.airports??[{id:field,name:field,x:0,z:0,elevationM:origin?.elevationM,landable:true}];
   this.map?.dispose?.();
   this.map=null;
   this.version++;
  }
  if(this.route&&this.host===hostTask&&this.routeField===field)return;
  this.host=hostTask;
  this.routeField=field;
  this.followHost=!!hostTask;
  if(!hostTask&&origin?.icao==='ENLB'&&Number.isFinite(origin.lat)&&Number.isFinite(origin.lon))this.route=parseCup(exampleCup,origin);
  else{
   const points=(hostTask?.points??frame.taskPoints??[]).map((p,i)=>({
    ...p,id:p.id??field+'-'+i,radius:p.radius??200,elevationM:p.elevationM??height(p.x,p.z)
   }));
   this.route={title:hostTask?.name??'Local task',points:[...points,...this.airports],legs:points};
  }
  this.version++;
 }
 solve(s){
  const {frame:f,nav:n,target}=s;
  this.wind=Number.isFinite(f.windEast)&&Number.isFinite(f.windNorth)?
   {east:f.windEast,north:f.windNorth,method:'Simulator'}:s.soaring.wind;
  const polar=adjusted(s.polar,s.mass,s.water,s.bugs);
  const {height,regional}=this.provider;
  const from={...f,windEast:this.wind?.east,windNorth:this.wind?.north};
  const glide=p=>n.fix===3&&this.wind?finalGlide(polar,from,p,s.mc,this.thermal.reserve,height,!!regional):null;
  if(s.mode===6){
   s.near=n.fix?f.airports.filter(p=>p.landable!==false).map(p=>({
    p,g:glide(p),distance:Math.hypot(p.x-f.x,p.z-f.z)
   })).sort((a,b)=>s.byDistance?a.distance-b.distance:(b.g?.margin??-Infinity)-(a.g?.margin??-Infinity)):[];
   s.page=Math.min(s.page,Math.max(0,s.near.length-1));
  }
  this.solution=s.mode<=2&&target&&n.fix===3&&f.airborne&&this.wind?
   s.mode===2?taskGlide(polar,from,s.course.legs.slice(s.course.index),s.mc,this.thermal.reserve,height,!!regional):glide(target):null;
 }
 draw(c,s){
  // Reuse the same solution for the pop-out and the cockpit texture.
  const key=[this.version,s.mode,s.target?.id,s.course.index,s.mc,s.water,s.bugs,s.byDistance,s.nav.fix,s.frame.airborne].join('|');
  if(key!==this.key||s.tick-this.lastTick>=30){
   this.solve(s);this.lastTick=s.tick;this.key=key;
  }
  this.map??=chart(this);
  const drawn=overlay(c,s,this)||this.map(c,s);
  if(drawn&&!s.menu&&s.mode<=2){
   const real=warningFor(s.frame,this.sectors),practice=airspace(s,this);
   const warning=real?real.status+' · '+real.name+' · activity unknown':
    !['Off','Clear'].includes(practice)?'SIM ZONE · '+practice:null;
   if(warning){
    c.save();c.fillStyle='#922634';c.fillRect(0,182,480,32);
    c.fillStyle='white';c.textAlign='center';c.font='bold 18px Arial';c.fillText(warning,240,204,465);c.restore();
   }
  }
  return drawn;
 }
}
const unknown=()=>null;
export class LX9070 extends racingControls(withKeys(operational(Computer))){
 profile={name:'LX9070',width:480,height:800};
 mouseDials=true;
 constructor({polar,mass,onMacCready}){
  super({onMacCready});
  this.polar=polar;this.mass=mass;
 }
 dispose(){this.config?.map?.dispose?.();}
 reset(){
  this.dispose();
  super.reset();
  this.config=new Display();
  this.goalUp=false;this.needsDisplay=true;
 }
 action(command,direction){
  const accepted=super.action(command,direction);
  if(accepted)this.needsDisplay=true;
  return accepted;
 }
 update(frame,ms){
  const tick=frame.tick??Math.round(ms*.12);
  if(tick<this.tick){const powered=this.powered;this.reset();this.powered=powered}
  this.config.load(frame);
  this.sample({...frame,tick,fix:frame.fix??0,airports:this.config.airports,points:this.config.route.points});
 }
 draw(ctx){render(ctx,this)}
}
