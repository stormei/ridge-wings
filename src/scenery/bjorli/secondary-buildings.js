import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {triangles} from '../buildings.js';

const slate=0x373b3e,cream=0xede7d7,glass=0x364854,stone=0x88847a;
export function frame(origin,angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 return (x,y,z)=>new Vector3(origin.x+x*c-z*s,origin.y+y,origin.z+x*s+z*c);
}

// Cap a closed mapped outline and drop its skirt into the sampled ground.
export function slab(g,ring,top,base,roof,wall){
 const pts=ring.map(([x,z])=>new Vector2(x,z));
 const cap=pts.map(p=>new Vector3(p.x,top,p.y));
 for(const [a,b,c] of triangles(pts))g.triangle(cap[c],cap[b],cap[a],roof);
 for(let i=0;i<pts.length;i++){
  const a=cap[i],b=cap[(i+1)%pts.length],u=a.clone(),v=b.clone();
  u.y=base(a.x,a.z);v.y=base(b.x,b.z);
  g.triangle(a,b,v,wall);g.triangle(a,v,u,wall);
 }
}

function gable(g,p,angle,length,width,h,rise,tint,roof,windows=true){
 const l=length/2,d=width/2;
 g.box(p(0,(h-2)/2,0),length,h+2,width,angle,tint);
 g.box(p(0,-.9,0),length+.26,2.6,width+.26,angle,stone);
 for(const side of [-1,1]){
  g.beam(p(0,h+rise,0),p(0,h-.25,side*(d+.5)),length+1,.29,roof);
  g.triangle(p(side*l,h,-d),p(side*l,h,d),p(side*l,h+rise,0),tint);
  if(!windows)continue;
  const count=Math.max(1,Math.floor(length/3.6));
  for(let j=0;j<count;j++){
   const x=length*((j+.5)/count-.5);
   for(let y=2;y<h-.7;y+=3){
    g.box(p(x,y,side*d),1.42,1.73,.16,angle,cream);
    g.box(p(x,y,side*(d+.09)),1.16,1.49,.1,angle,glass);
    g.box(p(x,y,side*(d+.15)),.075,1.5,.06,angle,cream);
   }
  }
 }
}

function church(g,id,p,a){
 const stave=id==='p98',cross=stave||id==='p72'||id==='p100';
 const wall=stave?0x51372b:id==='p100'?0x8e8578:id==='p53'?0x9a4938:cream;
 const roof=stave?0x281f1a:id==='p72'?0x514139:slate;
 const length=stave?22:cross?24:18;
 gable(g,p,a,length,9,6,5,wall,roof);
 if(cross)gable(g,(x,y,z)=>p(-z,y,x),a+Math.PI/2,20,8,6,4.6,wall,roof);
 else gable(g,(x,y,z)=>p(x+10,y,z),a,5,6,4.5,3.4,wall,roof,false);
 const tx=cross?0:-7;
 if(stave){
  gable(g,p,a,14,6,10,3.8,wall,roof,false);
  // Tarred corner posts, projecting entrance, carved bargeboards and ridges.
  gable(g,(x,y,z)=>p(x-12,y,z),a,2.8,4.2,3,2.3,wall,roof,false);
  g.box(p(-13.45,1.36,0),.16,2.8,1.72,a,0x251e18);
  for(const x of [-10.9,10.9])for(const z of [-4.5,4.5])
   g.box(p(x,3,z),.33,6.35,.35,a,0x34291e);
  for(const sign of [-1,1])for(const side of [-1,1]){
   g.beam(p(sign*11.5,11,0),p(sign*11.5,5.7,side*5),.24,.32,0x6c4b32);
   g.beam(p(side*4.5,5.7,sign*10.5),p(0,10.65,sign*10.5),.24,.32,0x6c4b32);
   g.box(p(side*4,3,sign*9.9),.32,6.28,.36,a,0x34291e);
  }
  for(const y of [6,10,13])g.box(p(0,y+.1,0),y===6?22:14,.22,y===6?9.4:6.4,a,0x39291f);
  for(const sign of [-1,1]){
   for(const [x,z,y] of [[11,0,11],[7,0,13.8],[0,10,10.6]]){
    const u=sign*(x?x+1.2:0),v=sign*(z?z+1.2:0);
    const tip=p(u,y+1.15,v);
    g.beam(p(sign*x,y,sign*z),tip,.25,.29,wall);
    g.beam(tip,p(u,y+1.6,v),.18,.23,wall);
   }
   for(const x of [-8,8])g.beam(p(x,5,sign*4.5),p(x,2.9,sign*6),5.6,.3,roof);
  }
 }
 const top=stave?16:cross?15:13;
 g.box(p(tx,top-4,0),4.4,8,4.4,a,wall);
 for(const side of [-1,1])for(const u of [-.6,.6]){
  g.box(p(tx+u,top-1.5,side*2.2),.66,1.7,.14,a,0x2b2926);
  g.box(p(tx+side*2.2,top-1.5,u),.14,1.7,.66,a,0x2b2926);
 }
 g.box(p(tx,top,0),5,.55,5,a,roof);
 g.cone(p(tx,top+4.5,0),3.45,9,roof);
 g.box(p(tx,top+9.7,0),.14,2,.14,a,0xc9a562);
 g.box(p(tx,top+10,0),1.14,.14,.14,a,0xc9a562);
 g.box(p(-length/2,1.55,0),.24,3.1,2.1,a,0x46332c);
}

export function buildings(g,id,site,ground){
 const {kind}=site;
 for(const b of site.buildings){
  const [x,z,l,d,a]=b.box,base=ground(x,z);
  const p=frame(new Vector3(x,base,z),a);
  if(kind==='church'){church(g,id,p,a);continue;}
  const civic=kind==='school',station=kind==='station',hangar=kind==='heliport';
  const timber=kind==='museum'||kind==='lodge';
  const tint=hangar?0xc6ccc9:civic?0xa25d47:station?0xba7247:timber?0x694638:
   [0x914436,0xe3d8bf,0xaa8051,0x774735][Number(b.id)%4];
  const h=hangar?7:civic?6.8:b.type==='apartments'?10:station&&l>14?6.6:l<7?2.6:timber?3.8:5;
  if(id==='p102'){
   // The station outline resolves into a long hall between offset end wings.
   for(const [u,v,length,width,eave,angle] of [
    [45646.65,18510.2,33.5,11.55,6.6,a],
    [45652,18488.2,12.1,9.5,7.4,a],
    [45641.1,18531,17.95,10.6,7.4,a-Math.PI/2]]){
    const wing=frame(new Vector3(u,base,v),angle);
    gable(g,wing,angle,length,width,eave,3.3,0xa15c3e,slate);
    g.box(wing(-length*.25,eave+3.1,.85),.85,2.4,1.1,angle,0x755447);
   }
   const hall=frame(new Vector3(45646.65,base,18510.2),a);
   for(const side of [-1,1]){
    g.box(hall(0,3.45,side*7.1),28,.25,3.1,a,slate);
    for(let x=-12;x<=12;x+=6)g.box(hall(x,1.7,side*8.15),.16,3.55,.16,a,cream);
    g.box(hall(0,1.5,side*5.85),2.2,3,.3,a,0x3a352c);
   }
  }else if(b.outline&&(civic||hangar||l>28||d>15)){
   slab(g,b.outline,base+h,(u,v)=>Math.min(base,ground(u,v))-.7,slate,tint);
   for(let i=0;i<b.outline.length;i++){
    const [u,v]=b.outline[i],[m,n]=b.outline[(i+1)%b.outline.length];
    const len=Math.hypot(m-u,n-v);
    if(len<4)continue;
    const angle=Math.atan2(n-v,m-u);
    const bay=frame(new Vector3(u,base,v),angle);
    if(hangar){
     if(len>18)g.box(bay(len/2,2.9,0),len*.76,5.8,.22,angle,0x62686a);
    }else for(let y=2;y<h-1;y+=3)for(let j=2;j<len-1;j+=3)
     g.box(bay(j,y,0),2,1.54,.25,angle,glass);
   }
   for(let j=-1;j<=1;j++)g.box(p(l*j*.21,h+.38,0),1.6,.8,1.4,a,stone);
  }else{
   gable(g,p,a,l,d,h,Math.min(d*.37,4),tint,kind==='museum'?0x616040:slate);
   if(l>7)g.box(p(.27*l,h+Math.min(d*.33,3.6),.13*d),.8,2.4,.86,a,0x6f574c);
   g.box(p(-l/2,1.28,0),.2,2.6,1.8,a,0x423733);
   if(station){
    g.box(p(0,3.45,d/2+1),l*.84,.23,2.6,a,slate);
    for(const sign of [-1,1])g.box(p(sign*l*.37,1.5,d/2+1.9),.2,4,.2,a,tint);
   }
  }
 }
}
