// Local metres, positive z south. Read already-launched parcels only.
// The cap is an independent observation from the last M63 cloud upload.
// Never use it to choose an updraft, complete a gap or steer a strand.
const range=3900;
const clamp=x=>Math.max(0,Math.min(1,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function cloudFeed(cap){
 const c=cap?.moistColumn;
 if(!c||!(c.top>c.base))return null;
 const state=c.drying>.25?'Fading':c.feed>.25?'Feeding':'Weak feed';
 return {x:c.x,y:c.base,z:c.z,state,feed:c.feed,drying:c.drying};
}

// Yield after each weather query so a turn or teleport cannot require a
// frame's worth of sounding interpolation. Slice gaps remain gaps.
export function* scanThermals(air,focus,base,forward){
 const floor=Math.min(-500,focus.y-100),step=(base-floor)/13;
 const levels=Array.from({length:14},(_,i)=>base-i*step);
 const sites=new Map();
 for(const [layer,y] of levels.entries()){
  const sources=air.sources({x:focus.x,y,z:focus.z},false);
  yield;
  for(const s of sources){
   if(!s.id||s.strength<.25||y<=s.ground+15||y>s.top||distance(s,focus)>range+500)continue;
   const point={x:s.x,y,z:s.z,radius:s.radius,layer};
   const d=distance(point,focus);
   const ahead=((s.x-focus.x)*forward.x+(s.z-focus.z)*forward.z)/Math.max(d,1);
   const score=(1+Math.max(0,ahead)*3)*Math.min(s.strength,3)/(600+d);
   let site=sites.get(s.id);
   if(!site){
    const angle=(s.sourceX*.017+s.sourceZ*.021)%6.28;
    site={id:s.id,angle,points:[],score:0};
    sites.set(s.id,site);
   }
   site.points.push(point);
   site.score=Math.max(site.score,score);
  }
 }
 const columns=[...sites.values()].filter(s=>s.points.length>=2)
  .sort((a,b)=>b.score-a.score).slice(0,5);
 const surface=air.airSurface?.();
 function* read(p){
  if(surface){
   const ground=surface.frame.toSceneY(surface.atmosphereMsl(p.x,p.z));
   if(!(p.y>ground+10))return 0;
  }
  const up=air.thermal(p,false);
  yield;
  return Number.isFinite(up)?up:0;
 }
 // Sample the return flow rather than assuming a ring of sink exists.
 for(const site of columns){
  const {points}=site;
  for(let i=0;i<points.length;i++){
   const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
   p.up=yield* read(p);
   const angle=Math.atan2(b.z-a.z,b.x-a.x)+Math.PI/2;
   p.sides=[];
   for(const sign of [-1,1]){
    const r=sign*2.5*p.radius;
    const side={radius:p.radius,x:p.x+r*Math.cos(angle),z:p.z+r*Math.sin(angle),y:p.y};
    side.up=yield* read(side);
    p.sides.push(side);
   }
  }
 }
 // Resolve the aircraft's actual altitude independently of the drawing grid.
 const slice=new Map(air.sources(focus,false).map(s=>[s.id,s]));
 yield;
 for(const site of columns){
  const s=slice.get(site.id);
  if(!s||focus.y<=s.ground||focus.y>=s.top)continue;
  const p={x:s.x,z:s.z,y:focus.y,radius:s.radius};
  p.up=yield* read(p);
  if(p.up>.15)site.wing=p;
 }
 return columns;
}

export function createThermalSurvey(){
 let pending,origin,last=-Infinity,next=0,columns=[],level;
 function clear(){
  pending=origin=undefined;columns=[];next=0;last=-Infinity;
 }
 return {clear,update(air,focus,base,forward,time){
  if(time<last||level!==base||origin&&(distance(focus,origin)>500||Math.abs(focus.y-origin.y)>120))clear();
  last=time;level=base;
  if(!pending&&time>=next){
   origin={x:focus.x,y:focus.y,z:focus.z};
   pending=scanThermals(air,origin,base,{x:forward.x,z:forward.z});
   next=time+1;
  }
  if(pending){
   const deadline=performance.now()+.85;
   for(let n=0;n<6;n++){
    const result=pending.next();
    if(result.done){columns=result.value;pending=null;break;}
    if(performance.now()>=deadline)break;
   }
  }
  return columns;
 }};
}

export function continuous(a,b){
 return b.layer===a.layer+1&&distance(a,b)<Math.max(3*(a.y-b.y),2*(a.radius+b.radius));
}

export const visionFade=(point,focus)=>clamp((range-distance(point,focus))/600);
