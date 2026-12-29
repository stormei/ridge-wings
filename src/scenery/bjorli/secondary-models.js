import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {deckHeight} from '../norwegian-roads.js';
import {landmarkGeometry} from './landmark-geometry.js';
import {buildings,frame,slab} from './secondary-buildings.js';
import {cascades,portal,walkway} from './landmark-models.js';

const metal=0x535d61,stone=0x908d82;
const lift=(p,h)=>new Vector3(p.x,p.y+h,p.z);
const normal=(a,b)=>new Vector3(a.z-b.z,0,b.x-a.x).normalize();
function each(path,fn){
 for(let i=1;i<path.length;i++)fn(path[i-1],path[i],i);
}
function resample(path,step,point){
 const result=[point(path[0])];
 each(path,([x,z],[u,v])=>{
  const n=Math.ceil(Math.hypot(u-x,v-z)/step);
  for(let j=1;j<=n;j++)result.push(point([x+(u-x)*j/n,z+(v-z)*j/n]));
 });
 return result;
}

function bridge(g,span,ground,id){
 const {deck,path,width}=span;
 // Reuse the M25 station values, chord and crossfall limit on curved spans.
 each(path,([x,z,start],[u,v,end],index)=>{
  const angle=Math.atan2(v-z,u-x),count=Math.ceil((end-start)/2);
  let last;
  for(let i=0;i<=count;i++){
   const t=i/count,a=x+(u-x)*t,b=z+(v-z)*t;
   const h=deckHeight(deck,start+(end-start)*t,ground);
   const dx=-Math.sin(angle)*width/2,dz=Math.cos(angle)*width/2;
   const y=Math.max(h,ground(a,b),ground(a+dx,b+dz),ground(a-dx,b-dz))+.24;
   const p=frame(new Vector3(a,y,b),angle);
   if((!i&&index===1)||(i===count&&index===path.length-1)){
    g.box(p(0,-2.7,0),1.6,4.8,width+.55,angle,stone);
    for(const sign of [-1,1])g.box(p(0,.32,sign*(width/2+.18)),.8,1.8,.5,angle,stone);
   }
   if(last)for(const sign of [-1,1]){
    const d=sign*(width/2-.32);
    g.beam(last(0,-1,d),p(0,-1,d),.42,.58,id==='p82'?0x796e60:metal);
    g.beam(last(0,-1.28,d),p(0,-1.28,d),.58,.1,0x737674);
    if(id==='p38')g.box(p(0,-2.15,d),.32,3.2,.42,angle,stone);
   }
   last=p;
  }
 });
}

function rail(g,path,point,detail=false){
 const pts=resample(path,4,p=>point(p,.51));
 each(pts,(a,b)=>{
  const side=normal(a,b);
  const angle=Math.atan2(b.z-a.z,b.x-a.x);
  g.beam(lift(a,-.51),lift(b,-.51),3.9,.56,0x66615b);
  for(const d of [-.755,.755])
   g.beam(lift(a,-.07).addInPlace(side.scale(d)),lift(b,-.07).addInPlace(side.scale(d)),.09,.15,metal);
  const count=Math.max(1,Math.round(Vector3.Distance(a,b)/.68));
  for(let i=0;i<count;i++){
   const c=lift(Vector3.Lerp(a,b,(i+.5)/count),-.2);
   if(detail){
    g.box(c,.24,.14,2.6,angle,i%2?0x45392e:0x504337);
    for(const d of [-.755,.755])g.box(lift(c,.08).addInPlace(side.scale(d)),.19,.04,.29,angle,metal);
   }else{
    // A top face per sleeper keeps the multi-track Dombås yard compact.
    const p=frame(c,angle),u=p(-.12,.055,-1.3),v=p(.12,.055,1.3);
    g.triangle(u,p(-.12,.055,1.3),v,0x514639);
    g.triangle(u,v,p(.12,.055,-1.3),0x514639);
   }
  }
 });
}

function yard(g,site,point){
 // The local settlement already owns the roofs. Fence the pasture side
 // of the nearest drive and leave the courtyard entrances open.
 const paths=site.tracks.map(path=>resample(path,3.5,p=>point(p)));
 for(const path of paths)each(path,(a,b,i)=>{
  const side=normal(a,b);
  if((site.x-a.x)*side.x+(site.z-a.z)*side.z>0)side.negateInPlace();
  const post=q=>point([q.x+side.x*4.2,q.z+side.z*4.2]);
  const u=post(a),v=post(b);
  if(i%9===0||site.houses.some(([x,z,l,d])=>Math.hypot(x-u.x,z-u.z)<Math.hypot(l,d)/2+2))return;
  g.beam(lift(u,-.32),lift(u,1.26),.17,.17,0x796346);
  for(const h of [.46,1.01])g.beam(lift(u,h),lift(v,h),.1,.14,0x9f8561);
 });
 const [x,z,l,d,a]=site.houses.reduce((u,v)=>u[2]>v[2]?u:v);
 const p=frame(point([x,z]),a);
 for(let j=0;j<3;j++){
  const v=p(-l*.25+j*1.65,0,-d/2-2.25);
  if(paths.some(path=>path.some(q=>Math.hypot(v.x-q.x,v.z-q.z)<4)))continue;
  const c=point([v.x,v.z],.59);
  g.box(c,1.45,1.27,1.4,a,0xe5e3ce);
  g.box(lift(c,.04),1.47,.13,1.42,a,0xbdbfaf);
 }
}

// Intersect successive scanlines with the mapped ice margin. A shared
// grid keeps the interior continuous while resampling the active ground.
function ice(g,{path,holes},point){
 const zs=path.map(p=>p[1]),step=24;
 let previous=[];
 for(let z=Math.min(...zs);z<=Math.max(...zs);z+=step){
  const cuts=[];
  for(const ring of [path,...holes])each(ring,([x,a],[u,b])=>{if((a>z)!==(b>z))cuts.push(x+(u-x)*(z-a)/(b-a));});
  cuts.sort((a,b)=>a-b);
  const row=[];
  for(let i=1;i<cuts.length;i+=2){
   const left=cuts[i-1],right=cuts[i];
   const v=x=>point([x,z],Math.min(2.8,.6+Math.min(x-left,right-x)*.09));
   const strip=[v(left)];
   for(let x=(Math.floor(left/step)+1)*step;x<right;x+=step)strip.push(v(x));
   strip.push(v(right));row.push(strip);
   for(const last of previous){
    const lo=Math.max(left,last[0].x),hi=Math.min(right,last.at(-1).x);
    if(lo>=hi)continue;
    const cut=a=>a.filter(p=>p.x>=lo-step&&p.x<=hi+step);
    const a=cut(last),b=cut(strip);
    let j=0,k=0;
    while(j+1<a.length||k+1<b.length){
     const p=a[j],q=b[k];
     const r=(a[j+1]?.x??Infinity)<(b[k+1]?.x??Infinity)?a[++j]:b[++k];
     const slope=Math.abs(q.y-p.y)/step;
     const sunCup=Math.sin(p.x*.017+2*Math.cos(z*.014))+Math.sin(z*.026+p.x*.006);
     const snow=p.y+sunCup*13+6*Math.cos(p.x*.15+z*.11);
     g.triangle(p,q,r,slope>.56?0x91a8ac:snow<1040?0xa9bdc2:snow<1110?0xbecfd2:snow<1180?0xd1dcdd:0xdde4e3);
    }
   }
  }
  previous=row;
 }
}

function banks(g,id,site,point){
 const reed=id==='p21'||site.kind==='marsh';
 const lines=site.lines??[site.path];
 for(const line of lines)each(resample(line,reed?2.7:6,p=>point(p)),(a,b,i)=>{
  const side=normal(a,b);
  const n=Math.sin(i*133.17+site.x),m=Math.cos(i*8.34);
  const at=(d,h)=>point([a.x+d*side.x,a.z+d*side.z],h);
  if(!reed||i%5===0){
   const r=(id==='p60'?2.4:1.35)*(.4+n*n);
   g.boulder(at(m*2,-r*.21),r,i, n>.3?0x79786a:0x88857a);
   if(site.kind==='island'||id==='p60')for(let j=0;j<4;j++)
    g.boulder(at(m*4+j,.02),.3+j*.12,i+j,0x999180);
  }
  if(reed||site.kind==='island'&&i%4===0){
   for(let j=0;j<6;j++){
    const p=at(m*3+j*.25,-.13),q=lift(p,.63+.55*Math.cos(i+j)**2);
    q.x+=.26*n;q.z+=.18*m;
    g.beam(p,q,.12,.09,j%2?0x85834a:0x646934);
   }
  }
 });
}

export function buildSecondary(id,site,ground){
 const g=landmarkGeometry();
 const point=([x,z],h=0)=>new Vector3(x,ground(x,z)+h,z);
 if(site.buildings)buildings(g,id,site,ground);
 for(const path of site.paths??[])each(resample(path,3,p=>point(p,-.07)),(a,b)=>g.beam(a,b,1.25,.36,0x92826b));
 switch(site.kind){
 case 'cascade':cascades(g,point,site.path,site.width);break;
 case 'ice':ice(g,site,point);break;
 case 'shore':case 'marsh':case 'island':banks(g,id,site,point);break;
 case 'farm':yard(g,site,point);break;
 case 'bridge':for(const span of site.spans)bridge(g,span,ground,id);break;
 case 'station':
  for(const track of site.tracks)rail(g,track,point);
  for(const ring of site.platforms){
   const level=ring.reduce((s,p)=>s+point(p).y,0)/ring.length+.72;
   slab(g,ring,level,(x,z)=>ground(x,z)-.4,0xa8a59a,stone);
   if(id==='p102'){
    const [a,b]=ring.slice(1).map((p,i)=>[point(ring[i]),point(p)]).sort(([a,b],[c,d])=>Vector3.Distance(d,c)-Vector3.Distance(a,b))[0];
    if(Vector3.Distance(a,b)>14){
     const side=normal(a,b),mid=Vector3.Lerp(a,b,.5);
     const centre=ring.reduce((sum,q)=>sum.add(point(q)),new Vector3()).scale(1/ring.length);
     if(Vector3.Dot(side,centre.subtract(a))<0)side.negateInPlace();
     mid.addInPlace(side.scale(1.85));mid.y=level;
     const angle=Math.atan2(b.z-a.z,b.x-a.x),p=frame(mid,angle),l=Math.min(42,Vector3.Distance(a,b)*.75);
     g.box(p(0,3.45,0),l,.28,3.5,angle,metal);
     for(let x=-l/2+1;x<l/2;x+=6)g.box(p(x,1.7,0),.18,3.5,.18,angle,stone);
    }
   }
  }
  break;
 case 'tunnel':
  for(const line of site.ends){
   rail(g,line,point,true);
   const [x,z]=line[0];
   portal(g,[[x,z,ground(x,z)+583.51],line[1]]);
  }
  break;
 case 'walk':{
  const path=resample(site.path,2,p=>point(p));
  const level=Math.max(...path.map(p=>p.y))+.65;
  for(const [i,p] of path.entries()){
   if(i%7===0)g.beam(lift(p,-.6),new Vector3(p.x,level,p.z),.32,.32,metal);
   p.y=level;
  }
  walkway(g,path,1.85);
  walkway(g,resample(site.link,2,([x,z])=>new Vector3(x,level,z)),1.85);
  for(const ramp of site.ramps){
   const approach=resample(ramp,1.8,p=>point(p,.21));
   for(const [i,p] of approach.entries())
    p.y=Math.max(p.y,level+(approach.at(-1).y-level)*i/(approach.length-1));
   walkway(g,approach,1.85);
  }
  break;
 }
 case 'pier':
  for(const track of site.tracks)rail(g,track,point);
  for(const ring of site.piers){
   slab(g,ring,-581.1,()=>-585,0x918878,0x595952);
   each(ring,([x,z],[u,v])=>{
    if(Math.hypot(u-x,v-z)>5){
     const p=new Vector3(x,-580.8,z);
     g.box(p,.55,.77,.55,0,metal);g.box(lift(p,.38),.85,.13,.65,0xffbf42);
    }
   });
  }
  break;
 case 'heliport':{
  const p=frame(point([site.x,site.z],.36),site.buildings[0].box[4]);
  slab(g,site.pad,p(0,0,0).y,(x,z)=>ground(x,z)-.4,0x666767,stone);
  each(site.pad,([x,z],[u,v])=>g.beam(new Vector3(x,p(0,.05,0).y,z),new Vector3(u,p(0,.05,0).y,v),.32,.09,0xf3da87));
  for(const d of [-2,2])g.beam(p(-3,.06,d),p(3,.06,d),.85,.1,0xf5f3df);
  g.beam(p(0,.06,-2),p(0,.06,2),.85,.1,0xf5f3df);break;
 }
 case 'furnace':{
  const p=frame(point([site.x,site.z]),.2);
  for(let j=0;j<17;j++){
   const w=8-j*.19;
   for(const side of [-1,1]){
    g.box(p(side*(w/2-.63),j*.5,0),1.26,.51,w,.2,j%2?0x736a59:stone);
    if(j>=6||side===1)g.box(p(0,j*.5,side*(w/2-.6)),w,.5,1.2,.2,0x827963);
   }
  }
  break;
 }
 }
 return g.finish();
}
