// North is -z. Samples are clocked by simulation ticks, independent of rendering.
const rad=Math.PI/180;
export const wrap=a=>(a%360+360)%360;
export const colour=(v,mc)=>v<=0?'#889098':v>mc?'#e72e25':v>=mc-.5?'#ef8a13':'#236bbb';
export function windComponents(e,n,bearing){
 if(![e,n,bearing].every(Number.isFinite))return null;
 const a=bearing*rad;
 return {tail:e*Math.sin(a)+n*Math.cos(a),cross:e*Math.cos(a)-n*Math.sin(a)};
}
export function describeWind(w){
 if(!w)return '—';
 const speed=Math.hypot(w.east,w.north);
 return speed<.05?'Calm':String(Math.round(wrap(Math.atan2(-w.east,-w.north)/rad))%360).padStart(3,'0')+'° / '+speed.toFixed(1)+' m/s';
}
// For constant wind, (ground speed² - TAS²)/2 is affine in the horizontal
// velocity components. Fit the slopes only after sampling complete turns.
export function fitWind(path){
 const valid=path.filter(p=>p.tas>0&&Number.isFinite(p.tas));
 if(valid.length<60)return null;
 let ex=0,ny=0;
 for(const p of valid){ex+=p.east;ny+=p.north}
 ex/=valid.length;ny/=valid.length;
 let xx=0,xy=0,yy=0,xq=0,yq=0;
 for(const p of valid){
  const x=p.east-ex,y=p.north-ny,q=(p.east**2+p.north**2-p.tas**2)/2;
  xx+=x*x;xy+=x*y;yy+=y*y;xq+=x*q;yq+=y*q;
 }
 const det=xx*yy-xy*xy;
 if(det<=.05*(xx+yy)**2)return null;
 const east=(xq*yy-yq*xy)/det,north=(yq*xx-xq*xy)/det;
 const rms=Math.sqrt(valid.reduce((sum,p)=>sum+(Math.hypot(p.east-east,p.north-north)-p.tas)**2,0)/valid.length);
 return rms<1?{east,north,rms,method:'Speed fit'}:null;
}
export class Soaring {
 constructor(){
  this.climbs=[];this.layers=new Map();this.clear();
 }
 clear(){
  this.turn=null;this.last=null;this.wind=null;this.triangle=null;
 }
 get mean(){return this.climbs.length?this.climbs.reduce((a,c)=>a+c.mean,0)/this.climbs.length:null}
 get active(){return !!this.turn?.triggered&&!this.turn.dismissed}
 exit(){if(this.turn)this.turn.dismissed=true}
 sample(f,{enabled=true,angle=180}={}){
  const {tick,x,z,east,north,te,altitudeM:h,tasKts,headingDeg}=f;
  if(this.last&&tick<this.last.tick){this.clear();this.climbs=[];this.layers.clear()}
  if(!f.airborne||f.fix!==3||![tick,x,z,east,north,h].every(Number.isFinite)||Math.hypot(east,north)<3){
   this.clear();return;
  }
  if(this.last&&tick-this.last.tick>120)this.clear();
  if(this.last&&tick-this.last.tick<12)return;
  const prev=this.last,p={tick,x,z,h,east,north,tas:Number.isFinite(tasKts)?tasKts*1852/3600:null,track:wrap(Math.atan2(east,north)/rad),te};
  this.last=p;
  // Wind triangle assumes coordinated flight and a simulated heading source.
  if(Number.isFinite(tasKts)&&tasKts>0&&Number.isFinite(headingDeg)){
   const v=tasKts*1852/3600,a=headingDeg*rad;
   const smooth=(old,val)=>old==null?val:old+.05*(val-old);
   this.triangle={east:smooth(this.triangle?.east,east-v*Math.sin(a)),north:smooth(this.triangle?.north,north-v*Math.cos(a)),method:'Triangle'};
  }else this.triangle=null;
  const band=Math.floor(h/300),stored=this.layers.get(band);
  this.wind=stored&&tick-stored.tick<=120*300?stored:this.triangle;
  if(!prev||!Number.isFinite(te)||!Number.isFinite(prev.te)){this.turn=null;return}
  const dt=(tick-prev.tick)/120,delta=wrap(p.track-prev.track+180)-180;
  if(Math.abs(delta)>60*dt){this.turn=null;return}
  if(Math.abs(delta)<3*dt){
   if(this.turn&&tick-this.turn.end.tick>=360)this.finish();
   return;
  }
  const dir=Math.sign(delta);
  if(this.turn&&this.turn.dir!==dir)this.finish();
  const t=this.turn??={dir,start:prev,end:prev,degrees:0,circles:0,sum:0,seconds:0,sectors:Array(24),path:[],peak:null};
  t.end=p;t.degrees+=Math.abs(delta);t.sum+=te*dt;t.seconds+=dt;t.mean=t.sum/t.seconds;
  if(enabled&&t.degrees+1e-7>=angle)t.triggered=true;
  if(!enabled)t.triggered=false;
  const sector=Math.floor(wrap(p.track-dir*90+7.5)/15);
  t.sectors[sector]={...p,sector};
  t.peak=t.sectors.reduce((best,s)=>!best||s.te>best.te?s:best,null);
  t.path.push(p);if(t.path.length>900)t.path.shift();
  if(t.degrees+1e-7>=(t.circles+1)*360){
   t.circles++;
   if(t.circles>=3){
    const frac=Math.min(1,Math.max(0,(t.degrees-360*t.circles)/Math.abs(delta)));
    const elapsed=(tick-t.start.tick-frac*(tick-prev.tick))/120;
    const east=(x-(x-prev.x)*frac-t.start.x)/elapsed,north=(t.start.z-z+(z-prev.z)*frac)/elapsed;
    const drift={east,north,method:'Drift',tick};
    const fitted=fitWind(t.path);
    this.wind=fitted?{...fitted,drift,tick}:drift;
    this.layers.set(band,this.wind);
   }
  }
 }
 finish(){
  const t=this.turn;
  if(t?.circles){
   this.climbs.push({mean:t.mean,gain:t.end.h-t.start.h,seconds:t.seconds,dir:t.dir,circles:t.circles,start:t.start.h,end:t.end.h});
   if(this.climbs.length>4)this.climbs.shift();
  }
  this.turn=null;
 }
}
