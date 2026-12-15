export const GUIDE_CLIPS={
 welcome:['guide-welcome','Welcome aboard. Follow the marker ahead. We’ll find some rising air.'],
 smooth:['guide-small-smooth','Keep your movements small and smooth. You’re doing fine.'],
 lift:['guide-rising-air-v2','Hear that? You’ve found rising air.'],
 left:['guide-hold-left','Hold a gentle left turn. Let’s stay in this lift.'],
 ease:['guide-ease-turn','Ease the turn a little. The strongest lift is just ahead.'],
 hold:['guide-hold-turn','Hold this turn and watch your altitude increase.'],
 core:['guide-return-core','We’re drifting out of the lift. Follow the marker back towards the core.'],
 gained:['guide-gained-150','Nice work. You’ve gained a hundred and fifty metres.'],
 finish:['guide-finish-marker','Now level the wings and head towards the finish marker.'],
 height:['guide-enough-height','You’ve got enough height.'],
 complete:['guide-excellent-flying','Excellent flying. You found a thermal, climbed, and made it home.']
};
export function createFirstThermal(){
 let stage='off',time=0,base=0,gain=0,stable=0,core={x:0,z:0},home={x:0,z:0},sent=new Set(),pending=[],latest=null;
 const say=id=>{if(!sent.has(id)){sent.add(id);pending.push(id);}};
 return {
  get active(){return stage!=='off';},get stage(){return stage;},get core(){return core;},get home(){return home;},get time(){return time;},get gain(){return gain;},
  reset(){stage='off';pending=[];sent.clear();},
  start(p,heading){stage='find';time=gain=stable=0;base=p.y;sent.clear();pending=[];home={x:p.x,y:p.y+50,z:p.z};core={x:p.x+Math.sin(heading)*1100,z:p.z-Math.cos(heading)*1100};say('welcome');},
  lift(p){if(stage==='off'||stage==='complete'||stage==='failed')return 0;const d=Math.hypot(p.x-core.x,p.z-core.z);return 3.6*Math.exp(-.5*(d/210)**2);},
  target(){return stage==='glide'?home:core;},
  valid(id){
   if(latest){const {p,bank,heading}=latest,d=Math.hypot(p.x-core.x,p.z-core.z);
    if(id==='left'&&!(stable>7&&bank<-.12&&bank>-.65))return false;
    if(id==='hold'&&!(stable>18&&Math.abs(bank)>.18&&Math.abs(bank)<.75))return false;
    if(id==='core'&&!(d>290&&stable===0))return false;
    if(id==='ease'&&!(d>100&&Math.cos(Math.atan2(core.x-p.x,-(core.z-p.z))-heading)>.85&&Math.abs(bank)>.65))return false;
   }
   return id==='complete'?stage==='complete':id==='gained'||id==='finish'||id==='height'?stage==='glide':id==='welcome'||id==='smooth'?stage==='find':stage==='climb';
  },
  takeCue(){while(pending.length){const id=pending.shift();if(this.valid(id))return id;}return null;},
  update({p,heading,bank,climb,thermal,dt,active,ground}){
   if(!active||['off','complete','failed'].includes(stage))return;
   dt=Math.max(0,Math.min(.1,dt));time+=dt;
   latest={p:{...p},bank,heading};
   if(p.y-ground<12||time>720){stage='failed';pending=[];return;}
   if(time>12&&stage==='find')say('smooth');
   const distance=Math.hypot(p.x-core.x,p.z-core.z);
   stable=climb>.5&&thermal>.7?stable+dt:0;
   if(stage==='find'&&stable>3){stage='climb';base=p.y;say('lift');}
   if(stage==='climb'){
    gain=Math.max(0,p.y-base);
    if(stable>7&&bank<-.12&&bank>-.65)say('left');
    if(stable>18&&Math.abs(bank)>.18&&Math.abs(bank)<.75)say('hold');
    const bearing=Math.atan2(core.x-p.x,-(core.z-p.z));
    const ahead=Math.cos(bearing-heading)>.85;
    if(distance>100&&ahead&&Math.abs(bank)>.65)say('ease');
    if(distance>290&&stable===0)say('core');
    if(gain>=150){stage='glide';pending=[];say('gained');say('finish');}
   }
   if(stage==='glide'){
    const d=Math.hypot(p.x-home.x,p.z-home.z);
    if(p.y-ground>180+d/20)say('height');
    if(d<90&&Math.abs(p.y-home.y)<90&&p.y-ground>100){stage='complete';pending=[];say('complete');}
   }
  }
 };
}
