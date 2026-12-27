import {visibleBase} from './m51-cockpit-pilot.mjs';

const unit=x=>Math.max(0,Math.min(1,x));
const threshold=.045;

function view(pixels,pose){
 const {width,height}=pixels;
 return {pixels,pose,width,height,fading:[],f:height/(2*Math.tan(pose.fov*Math.PI/360)),
  cos:Math.cos(pose.pitch),sin:Math.sin(pose.pitch)};
}

// Project the same physical patch into both cockpit images. Approximate
// the cloud face by a vertical plane through the photographed shelf.
// Undo aircraft motion and drift with the briefing wind. The aim point
// includes a lean correction for lift below base, so do not track it.
function compare(now,old,cue,height=0){
 const p=now.pose,q=old.pose,dt=p.time-q.time;
 const wind=p.windMps*dt;
 const dx=p.x-q.x+wind*Math.sin(p.windFrom);
 const dz=p.z-q.z-wind*Math.cos(p.windFrom);
 const right=dx*Math.cos(q.heading)+dz*Math.sin(q.heading);
 const forward=dx*Math.sin(q.heading)-dz*Math.cos(q.heading);
 const sin=Math.sin(p.heading-q.heading),cos=Math.cos(p.heading-q.heading);
 const centre=(now.height/2-cue.y)/now.f;
 const range=(p.base+height-p.altitude)*(now.cos-centre*now.sin)/(now.sin+centre*now.cos);
 const current=sample(),past=sample();
 let shared=0,wasFading=false,error=0;
 for(let j=-4;j<=26;j++){
  const y=Math.round(cue.y-j*now.height*.018);
  if(y<.025*now.height||y>.95*now.height)continue;
  const v=(now.height/2-y)/now.f;
  const depth=range/(now.cos-v*now.sin);
  if(depth<=0)continue;
  const up=p.altitude-q.altitude+depth*(now.sin+v*now.cos);
  for(let k=-5;k<=5;k++){
   const x=Math.round(cue.x+k*now.height*.022);
   const side=(x-now.width/2)*depth/now.f;
   const across=right+cos*side+sin*range;
   const ahead=forward+cos*range-sin*side;
   const z=old.cos*ahead+old.sin*up;
   if(z<=0)continue;
   const ox=Math.round(old.width/2+old.f*across/z);
   const oy=Math.round(old.height/2-old.f*(old.cos*up-old.sin*ahead)/z);
   if(ox<.05*old.width||ox>.95*old.width||oy<.025*old.height||oy>.95*old.height)continue;
   if(j===0&&k===0)wasFading=old.fading.some(c=>Math.hypot(c.x-ox,c.y-oy)<old.height*.11);
   const a=observe(current,now.pixels,x,y,j);
   const b=observe(past,old.pixels,ox,oy,j);
   shared+=Math.min(a,b);
   if(j<=5)error+=Math.abs(a-b);
  }
 }
 // A different bearing, a clipped view or a new cloud has no trend yet.
 if(current.low<60||current.high<55||past.shadow<6||shared<.4*Math.max(current.mass,past.mass))return;
 const crown=(current.crown-past.crown)/current.high;
 const shade=(current.shadow-past.shadow)/current.low;
 const change=.6*crown+.4*shade;
 return {time:q.time,crown,shade,change,wasFading,error:error/current.low};
}

// The photographed shelf is inside a finite layer. Estimate its height
// from the relative movement of the bottom contour, leaving the upper
// part free to grow. Penalize a missing view and poorly constrained range.
function matchShelf(now,views,cue,parallax){
 const measure=h=>views.map(old=>compare(now,old,cue,h)).filter(Boolean);
 let samples=measure(0),height=0;
 if(!parallax||!views.length)return {cue,samples};
 const loss=matches=>matches.reduce((sum,m)=>sum+m.error,0)/views.length+.4*(1-matches.length/views.length);
 let best=loss(samples);
 for(let h=50;h<=350;h+=50){
  const projected=measure(h);
  const fit=loss(projected)+.05*(h/350)**2;
  if(fit<best){best=fit;height=h;samples=projected;}
 }
 const p=now.pose,gap=p.base-p.altitude,scale=1+height/gap;
 const x=cue.east-cue.lean*Math.sin(cue.direction),z=cue.south+cue.lean*Math.cos(cue.direction);
 // The dark inflow lip already sits upwind of the cloud centre.
 // Allow half a typical cap radius of tilt before applying wind.
 // Limit this allowance when very close to base.
 const lean=cue.lean*(1-Math.min(.5,150/gap));
 const east=x*scale+lean*Math.sin(cue.direction),south=z*scale-lean*Math.cos(cue.direction);
 const distance=Math.hypot(east,south);
 if(Math.hypot(x,z)*scale>3000||distance<350||east*Math.sin(p.heading)-south*Math.cos(p.heading)<.75*distance)
  return {cue,samples:[]};
 return {cue:{...cue,east,south,lean,height},samples};
}

function sample(){
 return {mass:0,shadow:0,crown:0,high:0,low:0};
}
function observe(s,{out,channels,width},x,y,j){
 const i=(y*width+x)*channels,r=out[i];
 const cloud=unit((62-(out[i+2]-r))/34)*unit((r-35)/40);
 s.mass+=cloud;
 if(j<=5){
  s.low++;
  s.shadow+=cloud*unit((185-r)/60);
 }else{
  s.high++;
  // Include grey shoulders, with extra weight for sunlit growth.
  s.crown+=cloud*(.6+.4*unit((r-155)/65));
 }
 return cloud;
}

// Test harness only. Retain at most two preceding decoded screenshots.
// No scene data, lift readings, map coordinates of thermals or future frames.
export function createCloudTracker({parallax=false}={}){
 let history=[];
 return (pixels,pose)=>{
  const now=view(pixels,pose);
  history=history.filter(({pose:q})=>pose.time>q.time&&pose.time-q.time<=24&&q.base===pose.base);
  const candidates=[];
  const single=visibleBase(pixels,pose,c=>candidates.push(c));
  const patches=[];
  let choice,rank=-Infinity;
  const views=history.filter(h=>pose.time-h.pose.time>=4);
  for(const candidate of candidates.sort((a,b)=>b.score-a.score)){
   if(patches.some(c=>Math.hypot(c.x-candidate.x,c.y-candidate.y)<pixels.height*.12))continue;
   const {cue,samples}=matchShelf(now,views,candidate,parallax);
   const change=samples.reduce((s,m)=>s+m.change,0)/Math.max(1,samples.length);
   const state=!samples.length?'unconfirmed':change< -threshold?'dissipating':change>threshold?'growing':'steady';
   if(state==='dissipating')now.fading.push({x:cue.x,y:cue.y});
   // Do not chase another edge of a thinning formation on one rebound.
   // Only measured decay leaves a mark, so a hold cannot renew itself.
   const hold=samples.some(m=>m.wasFading)&&samples.filter(m=>m.change>threshold).length<2;
   patches.push({x:cue.x,y:cue.y,score:cue.score,state,change,samples,hold});
   if(hold||state==='unconfirmed'||state==='dissipating')continue;
   const score=cue.score+Math.min(24,change*160);
   if(score>rank){rank=score;choice={...cue,state,change};}
  }
  history=[...history.slice(-1),now];
  return {choice,observation:{single,patches}};
 };
}
