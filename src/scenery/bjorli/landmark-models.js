import {mardalsfossen} from './mardalsfossen.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import paths from './landmark-paths.json' with {type:'json'};
import {approaches,adjoining} from './kylling-track.js';
import {stationHouse,mountainHotel,serviceStation} from './village-models.js';
import {landmarkGeometry,timberBuilding} from './landmark-geometry.js';
import {LESJASKOGSVATNET_WATER} from './bjorli-water-data.js';

const steel=0x606666,slate=0x505355,concrete=0x96948a;
const offset=(p,y)=>new Vector3(p.x,p.y+y,p.z);
function divide(points,step){
 const out=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],n=Math.ceil(Vector3.Distance(a,b)/step);
  for(let j=1;j<=n;j++)out.push(Vector3.Lerp(a,b,j/n));
 }
 return out;
}
function segments(points,fn){
 for(let i=1;i<points.length;i++)fn(points[i-1],points[i],i);
}
function railway(g,points,approach){
 const path=divide(points,2.4);
 const sides=path.map((p,i)=>{
  let a=path[i-1]??p,b=path[i+1]??p;
  if(approach===0&&i===path.length-1){a=p;b={x:adjoining[0][0],z:adjoining[0][1]};}
  if(approach===1&&i===0){a={x:adjoining[1][0],z:adjoining[1][1]};b=p;}
  return new Vector3(a.z-b.z,0,b.x-a.x).normalize();
 });
 segments(path,(a,b,index)=>{
  g.beam(offset(a,-.57),offset(b,-.57),4.2,.54,0x77716a);
  const angle=Math.atan2(b.z-a.z,b.x-a.x);
  for(let i=0;i<4;i++)g.box(offset(Vector3.Lerp(a,b,i/4),-.23),.24,.16,2.6,angle,0x58473a);
  for(const s of [-.755,.755])
   g.beam(offset(a,-.08).addInPlace(sides[index-1].scale(s)),offset(b,-.08).addInPlace(sides[index].scale(s)),.075,.16,steel);
 });
}
// OSM tunnel 61378994 begins at the eastern end of the open approach.
// Recess the dark mouth behind a masonry ring. The interior is not traversable.
export function portal(g,[[x,z,h],[u,v]]=approaches[0]){
 const angle=Math.atan2(z-v,x-u),c=Math.cos(angle),s=Math.sin(angle);
 const p=(d,y,w)=>new Vector3(x+c*d-s*w,h-583+y,z+s*d+c*w);
 for(const sign of [-1,1]){
  g.box(p(1,1.3,sign*3.4),4,6.4,1.9,angle,0x625e55);
  g.beam(p(-.6,1.2,sign*3.55),p(-6,-.35,sign*5.6),1,4,0x706e63);
 }
 g.box(p(1,5.7,0),4,2.6,8.7,angle,0x625e55);
 g.box(p(1,7,0),4.3,.35,9,angle,0x4c4a45);
 g.box(p(.15,1.9,0),.3,5.4,5,angle,0x0c1012);
 for(let i=0;i<20;i++){
  const a=Math.PI*i/20,b=Math.PI*(i+1)/20;
  const edge=t=>p(.85,3.18+2.8*Math.sin(t),2.8*Math.cos(t));
  g.beam(edge(a),edge(b),4.15,.81,i%3===0?0x837d70:0x969083);
  const w=2.4*Math.cos((a+b)*.5),rise=2.4*Math.sin((a+b)*.5);
  g.box(p(-.22,3.1+rise*.5,w),.2,rise+.2,.39,angle,0x0c1012);
 }
 for(const sign of [-1,1])g.box(p(-1.13,1.2,sign*2.85),.3,4.1,.83,angle,0x898476);
}
export function walkway(g,points,width){
 segments(points,(a,b)=>{
  const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize();
  g.beam(a,b,width,.32,0x87624e);
  for(const s of [-1,1]){
   const p=a.clone().addInPlace(side.scale(s*width*.48)),q=b.clone().addInPlace(side.scale(s*width*.48));
   g.beam(p,offset(p,1.3),.1,.1,steel);
   g.beam(offset(p,1.3),offset(q,1.3),.11,.10,steel);
  }
 });
}
function resort(g,point){
 paths.lifts.forEach((line,index)=>{
  const chair=index===0;
  const towers=divide(line.map(p=>point(p)),chair?190:80).map(({x,z})=>point([x,z]));
  const angle=Math.atan2(towers.at(-1).z-towers[0].z,towers.at(-1).x-towers[0].x);
  const side=new Vector3(-Math.sin(angle),0,Math.cos(angle));
  const high=chair?13:6;
  for(const p of towers){
   g.beam(offset(p,-1),offset(p,high),.54,.54,steel);
   g.box(offset(p,high),.62,.48,chair?6:3,angle,steel);
  }
  for(const p of [towers[0],towers.at(-1)]){
   if(chair){
    // Machinery house and support frames share the cable heading.
    const forward=new Vector3(Math.cos(angle),0,Math.sin(angle));
    const lower=p===towers[0];
    const centre=p.clone().addInPlace(forward.scale(lower?10.6:0));
    const length=lower?21.1:17.6;
    const at=(x,y,z)=>offset(centre,y).addInPlace(forward.scale(x)).addInPlace(side.scale(z));
    const shell=(x,y,z,w,h,d,color)=>g.box(at(x,y,z),w,h,d,angle,color);
    shell(0,high-1.55,0,length,3.45,9,0x913a32);
    shell(0,high+.32,0,length+.7,.35,9.7,slate);
    for(const sign of [-1,1]){
     shell(0,high-2.93,sign*4.5,length,.44,.14,steel);
     for(let i=-4;i<=4;i++)shell(i*1.78,high-1.4,sign*4.51,1.6,1.23,.1,0x2c414e);
     for(const x of [-length*.34,0,length*.34]){
      const foot=at(x,0,sign*3.68);
      const base=point([foot.x,foot.z],-1);
      g.beam(base,at(x,high-3,sign*3.68),.56,.56,steel);
      g.box(base,.98,3,.98,angle,concrete);
     }
     shell(sign*length*.34,high-3.5,0,.72,.58,8.9,steel);
    }
    continue;
   }
   g.box(offset(p,high-1),6,3,4,angle,slate);
   g.box(offset(p,high+.6),7,.35,5,angle,0xb4b8b8);
  }
  segments(towers,(a,b)=>{
   for(const lane of [-1,1]){
    const cable=Array.from({length:9},(_,i)=>{
     const t=i/8;
     return offset(Vector3.Lerp(a,b,t),high-t*(1-t)*Vector3.Distance(a,b)*.065)
      .addInPlace(side.scale(lane*(chair?2.45:1.1)));
    });
    segments(cable,(p,q,i)=>{
     g.beam(p,q,.085,.085,0x454747);
     if(chair&&i%2===0){
      g.beam(q,offset(q,-3),.09,.09,steel);
      g.box(offset(q,-3),.8,.2,3,angle,slate);
      g.box(offset(q,-2.6).add(new Vector3(.36*lane*Math.cos(angle),0,.36*lane*Math.sin(angle))),.12,.8,3,angle,0x963b34);
     }
    });
   }
  });
 });
}

// Across the mapped watercourse, break the flow into an uneven blue-green
// centre, pale aerated seams and ragged edges. Render against visible triangles.
export function cascades(g,point,path,width){
 const points=divide(path.map(p=>point(p)),3);
 const bands=[0x658e92,0xb9d8d6,0x93babc,0xe1ece5,0x91b4b3,0x709699];
 let previous,station=0;
 points.forEach((p,i)=>{
  if(i)station+=Vector3.Distance(p,points[i-1]);
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize();
  const grade=Math.abs(b.y-a.y)/Math.max(.1,Math.hypot(b.x-a.x,b.z-a.z));
  const w=width*(.65+.17*Math.sin(i*.12)+.13*Math.sin(i*.49))*
   Math.min(1,.18+Math.min(i,points.length-1-i)/12);
  const row=Array.from({length:7},(_,j)=>{
   const q=p.clone().addInPlace(side.scale(w*((j-3)/6+.056*Math.sin(i*.38+j)+.055*Math.sin(i*.18))));
   const v=point([q.x,q.z],.55+Math.min(2.6,grade*.8)+.09*Math.sin(i+j));
   return Object.assign(v,{crossStream:j/6,station,grade});
  });
  if(previous)for(let j=0;j<6;j++){
   const foam=Math.sin(i*.49+j*8)+.42*Math.cos(j*1.6+i*.27);
   const tint=foam>.7?0xdbece4:foam<-.77?0x58787e:bands[j];
   g.quad(previous[j],row[j],row[j+1],previous[j+1],tint);
  }
  previous=row;
 });
}
function lake(g){
 // Use actual island margins, leaving lake rendering and its water level intact.
 let i=0;
 for(const {outer,holes} of LESJASKOGSVATNET_WATER){
  for(const ring of [...holes,outer]){
   for(let j=0;j<ring.length;j+=ring===outer?2:4){
    const [x,z]=ring[j],k=++i;
    const outlet=Math.min(Math.hypot(x-6290,z-735),Math.hypot(x-15341,z-5141));
    if(ring===outer&&outlet>165)continue;
    const r=.4+1.25*Math.sin(k*11)**2;
    g.boulder(new Vector3(x,28-.18,z),r,k*2.4,k%2?0x747367:0x88867a);
    if(outlet<130&&k%3===0){
     for(let n=0;n<7;n++){
      const p=new Vector3(x+Math.sin(n+k)*1.3,27.75,z+Math.cos(n-k));
      const tip=offset(p,.85+.39*Math.sin(k*n));tip.x+=.18;
      g.beam(p,tip,.07,.08,0x777942);
     }
    }
   }
  }
 }
}

export function buildLandmark(id,height,contacts,baked=false){
 const g=landmarkGeometry();
 if(id==='station'||id==='bjorliheimen')g.contacts=contacts;
 const point=([x,z],lift=0)=>new Vector3(x,height(x,z)+lift,z);
 const drape=(path,step,lift)=>divide(path.map(p=>point(p)),step).map(p=>point([p.x,p.z],lift));
 switch(id){
 case 'kylling':
  portal(g);
  approaches.forEach((line,i)=>railway(g,line.map(([x,z,h])=>new Vector3(x,h-583,z)),i));
  break;
 case 'bjorliheimen':if(!baked)mountainHotel(g,point([-1511.4,-1903.6]));break;
 case 'forecourt':serviceStation(g,point([-2044,-2634.7]),point([-2061,-2615.3]));break;
 case 'station':
  if(!baked)stationHouse(g,point([-2271.8,-2624.1]));
  railway(g,drape(paths.station,5,.48));
  segments(drape(paths.platform,3,.43),(a,b,i)=>{
   const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize();
   g.beam(a,b,3,.83,0x655f55);
   const top=offset(a,.424),end=offset(b,.424);
   g.beam(top,end,2.94,.025,[0x747069,0x77746b,0x6d6b64][i%3]);
   const lip=side.scale(-1.31);
   g.beam(offset(top,.018).add(lip),offset(end,.018).add(lip),.14,.023,0xccc1a2);
   g.beam(offset(top,.014).subtract(side.scale(1.46)),offset(top,.014).add(side.scale(1.46)),.035,.014,0x4f4d48);
  });
  break;
 case 'lesjaChurch':timberBuilding(g,point([5281.5,209]),-.163,'lesja');break;
 case 'overdal':timberBuilding(g,point([-9167,-11199]),-2.007,'overdal');break;
 case 'ski':resort(g,point);break;
 case 'lake':lake(g);break;
 case 'mardalsfossen':mardalsfossen(g,paths[id],point);break;
 case 'einbu':{
  // M25 supplies the deck and parapets. Add the bank seats and fascia beams.
  const [a,b]=paths.einbu.map(p=>point(p,.24));
  const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize();
  for(const p of [a,b])g.box(offset(p,-2.4),2,4.5,5.6,Math.atan2(b.z-a.z,b.x-a.x),concrete);
  for(const sign of [-1,1]){
   const line=divide([a,b],3);
   line.forEach((p,i)=>{const t=i/(line.length-1);p.y+=4*t*(1-t)*1.65-1;p.addInPlace(side.scale(sign*1.92));});
   segments(line,(p,q)=>g.beam(p,q,.45,.68,steel));
  }
  break;
 }
 case 'trollstigen':
  for(const line of paths.walk)walkway(g,drape(line,4,.68),2.1);
  walkway(g,[point([-29713.83,-24490.5],1),point([-29701.85,-24490.04],1)],5);
  // Stone retaining walls on the downhill shoulder of the mapped bends.
  for(const path of paths.bends)segments(drape(path,8,0),(a,b)=>{
   const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize().scale(3.5);
   const p=a.clone().add(side),q=a.clone().subtract(side);
   if(height(p.x,p.z)>height(q.x,q.z))side.negateInPlace();
   if(height(a.x+side.x,a.z+side.z)<a.y-.7)
    g.beam(offset(a,-1.65).add(side),offset(b,-1.65).add(side),.7,3.5,0x857f75);
  });
  break;
 case 'nesaksla':{
  for(const path of paths.summit)walkway(g,drape(path,4,.65),1.9);
  // Reference the same surveyed tower heights as the moving cabins.
  const [base,,top]=paths.gondola;
  const angle=Math.atan2(top[1]-base[1],top[0]-base[0]);
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(x,y,z)=>new Vector3(top[0]+c*x-s*z,686.3-583+y,top[1]+s*x+c*z);
  g.box(at(10,11,0),26,.75,15,angle,slate);
  g.box(at(10,-1,0),23,8.4,14,angle,concrete);
  g.box(at(17,7,0),11,7.5,14,angle,0x746453);
  for(const sign of [-1,1]){
   g.box(at(10,7,sign*6.8),23,7.4,.35,angle,0x354553);
   for(let x=0;x<23;x+=2)g.box(at(x,7,sign*7.05),.22,7.5,.38,angle,0x99795c);
   g.box(at(0,4,sign*6.4),1.2,13,.8,angle,steel);
  }
  break;
 }
 default:cascades(g,point,paths[id],{slettafossen:12,vermafossen:13,stigfossen:13}[id]);
 }
 return g.finish();
}
