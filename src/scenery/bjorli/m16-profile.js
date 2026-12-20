import {path,levelCm} from './m16-spine.js';

// ENLB metres east/south. Segment padding supports bank samples without
// testing every bend of the Rauma for every terrain grid point.
const radius=96,padding=radius*2,cell=128,bins=new Map(),segments=[];
let length=0,minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
for(let i=1;i<path.length;i++){
 const [x,z]=path[i-1],[u,v]=path[i];
 const span=Math.hypot(u-x,v-z);
 minX=Math.min(minX,x-radius,u-radius);maxX=Math.max(maxX,x+radius,u+radius);
 minZ=Math.min(minZ,z-radius,v-radius);maxZ=Math.max(maxZ,z+radius,v+radius);
 const s={x,z,index:i-1,dx:(u-x)/span,dz:(v-z)/span,span,start:length};
 segments.push(s);
 length+=span;
 for(let a=Math.floor((Math.min(x,u)-padding)/cell);a<=Math.floor((Math.max(x,u)+padding)/cell);a++){
  for(let b=Math.floor((Math.min(z,v)-padding)/cell);b<=Math.floor((Math.max(z,v)+padding)/cell);b++){
   const key=a+b*256;
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(s);
  }
 }
}
export const riverLength=length;
const spacing=length/(levelCm.length-1);
function levelAt(station){
 const pos=station/spacing,i=Math.min(levelCm.length-2,Math.floor(pos));
 return (levelCm[i]+(levelCm[i+1]-levelCm[i])*(pos-i))*.01;
}

// Use a chord across the nearby centreline to smooth tangent discontinuities
// where adjacent ELVIS segments meet.
function at(s,station,axis){
 let i=s.index;
 while(i>0&&station<s.start)s=segments[--i];
 while(i<segments.length-1&&station>s.start+s.span)s=segments[++i];
 return s[axis]+(station-s.start)*(axis==='x'?s.dx:s.dz);
}

export function riverProfile(x,z,blendBanks=false){
 if(!(x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ))return null;
 const list=bins.get(Math.floor(x/cell)+Math.floor(z/cell)*256);
 if(!list)return null;
 let best=radius*radius,nearest,station;
 for(let i=0;i<list.length;i++){
  const s=list[i],u=x-s.x,v=z-s.z;
  const t=Math.max(0,Math.min(s.span,u*s.dx+v*s.dz));
  const d=(u-t*s.dx)**2+(v-t*s.dz)**2;
  if(d<best){best=d;nearest=s;station=s.start+t;}
 }
 if(!nearest)return null;
 // A wide side channel can straddle the bisector of two bends at
 // different levels. Blend nearby projections continuously away from
 // the centreline. Use zero weight beyond twice the nearest distance.
 let level=levelAt(station);
 if(blendBanks&&best>1e-6){
  let sum=0,weight=0;
  for(const s of list){
   const u=x-s.x,v=z-s.z;
   const t=Math.max(0,Math.min(s.span,u*s.dx+v*s.dz));
   const d=(u-t*s.dx)**2+(v-t*s.dz)**2;
   if(d>=4*best)continue;
   const w=(1-Math.sqrt(d/best)*.5)**2;
   sum+=w*levelAt(s.start+t);weight+=w;
  }
  if(weight>0)level=sum/weight;
 }
 const a=Math.max(0,station-12),b=Math.min(length,station+12);
 const dx=at(nearest,b,'x')-at(nearest,a,'x'),dz=at(nearest,b,'z')-at(nearest,a,'z');
 const norm=Math.hypot(dx,dz);
 return {station,distance:Math.sqrt(best),level,
  grade:Math.max(0,(levelAt(a)-levelAt(b))/(b-a)),
  dx:norm?dx/norm:nearest.dx,dz:norm?dz/norm:nearest.dz};
}
