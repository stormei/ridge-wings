// Authored short challenge, separate from free-flight weather and scoring.
export function makeHomeCourse(heading,height){
 const forward={x:Math.sin(heading),z:-Math.cos(heading)},right={x:Math.cos(heading),z:Math.sin(heading)};
 const home={x:0,z:0,y:height(0,0)+150},start={x:-forward.x*4000,z:-forward.z*4000};
 const route=Array.from({length:41},(_,i)=>{const t=i/40,x=start.x*(1-t),z=start.z*(1-t);return{x,z,t,ground:height(x,z)};});
 // Start 45 m short of the conservative direct-glide safety envelope.
 const required=Math.max(home.y+4000/28,...route.map(p=>p.ground+100+p.t*4000/28));
 start.y=Math.max(height(start.x,start.z)+120,required-60);
 const sources=[{id:'near',name:'NEAR · WEAK',strength:2.1,radius:180,offset:650,side:-140},
  {id:'strong',name:'DETOUR · STRONG',strength:4.1,radius:220,offset:1300,side:650}].map(s=>({...s,x:start.x+forward.x*s.offset+right.x*s.side,z:start.z+forward.z*s.offset+right.z*s.side}));
 return{start,home,heading,sources};
}
export function arrivalEstimate(p,home,{windEast=0,windNorth=0,tas=28,height=()=>0}={}){
 const dx=home.x-p.x,dz=home.z-p.z,d=Math.hypot(dx,dz),tail=d?(windEast*dx-windNorth*dz)/d:0;
 const glide=28*Math.max(.3,Math.min(1.6,(tas+tail)/tas));
 let margin=p.y-home.y-d/glide;
 for(let i=1;i<=32;i++){const t=i/32; margin=Math.min(margin,p.y-d*t/glide-height(p.x+dx*t,p.z+dz*t)-100);}
 return margin;
}
export function createHomeChallenge(){
 let course=null,stage='off',time=0,arrival=-45,selected='near',gain=0,stable=0,base=0,found=false,last=null,sent=new Set(),pending=[],result='',nextEstimate=0;
 const say=id=>{if(!sent.has(id)){sent.add(id);pending.push(id);}};
 return{
  get active(){return stage!=='off';},get stage(){return stage;},get time(){return time;},get gain(){return gain;},get arrival(){return arrival;},get result(){return result;},get course(){return course;},
  get home(){return course?.home;},get core(){return course?.sources.find(s=>s.id===selected)||course?.sources[0];},get sources(){return course?.sources||[];},
  reset(){stage='off';pending=[];sent.clear();},
  start(plan){course=plan;stage='choose';time=gain=stable=nextEstimate=0;arrival=-45;selected='near';base=plan.start.y;found=false;last=null;sent.clear();pending=[];result='';},
  choose(id){if(['near','strong'].includes(id)&&!['off','complete','failed'].includes(stage)){selected=id;stage='choose';}},
  commit(){if(!['off','complete','failed'].includes(stage)){stage='glide';pending=[];say('finish');}},
  target(){return stage==='glide'?course.home:this.core;},
  lift(p){if(!this.active)return 0;return this.sources.reduce((v,s)=>v+s.strength*Math.exp(-.5*(Math.hypot(p.x-s.x,p.z-s.z)/s.radius)**2),0);},
  valid(id){if(id==='complete')return stage==='complete'&&found;if(id==='finish')return stage==='glide';if(id==='height')return arrival>30&&!['failed','complete'].includes(stage);if(id==='lift')return stable>2;if(id==='hold')return stable>12&&Math.abs(last?.bank)>.18;return false;},
  takeCue(){while(pending.length){const id=pending.shift();if(this.valid(id))return id;}return null;},
  update({p,bank,climb,thermal,dt,active,ground,windEast,windNorth,height}){
   if(!active||['off','complete','failed'].includes(stage))return;
   dt=Math.max(0,Math.min(.1,dt));time+=dt;last={bank};gain=Math.max(gain,p.y-base);
   if(time>=nextEstimate){arrival=arrivalEstimate(p,course.home,{windEast,windNorth,height});nextEstimate=time+.25;}
   if(p.y-ground<15||time>=420){stage='failed';pending=[];result=p.y-ground<15?'Out of height. Try taking lift earlier.':'Time expired. Try committing to the glide sooner.';return;}
   stable=climb>.4&&thermal>.7?stable+dt:0;
   if(stable>2){found=true;say('lift');}if(stable>12&&Math.abs(bank)>.18)say('hold');if(arrival>30)say('height');
   if(Math.hypot(p.x-course.home.x,p.z-course.home.z)<100&&Math.abs(p.y-course.home.y)<100&&p.y-ground>50){stage='complete';pending=[];say('complete');result=`HOME SAFE · ${Math.round(time)} s · ${Math.round(gain)} m gained · ${Math.max(0,Math.round(5000-time*8))} points`;}
  }
 };
}
