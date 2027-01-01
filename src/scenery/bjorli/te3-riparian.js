import {smoothstep} from '../airfield/ground.js';
import {isMappedVegetationExclusion} from '../vegetation/habitat.js';
import {isBjorliApronArea} from './bjorli-apron-height.js';
import {BJORLI_RUNWAY as strip} from './bjorli-airfield-layout.js';

const heading=strip.headingDeg*Math.PI/180,s=Math.sin(heading),c=Math.cos(heading);
const turn=2.39996323;

// The same local mapped road, path and building buffers used by the forest.
// Keep a clear margin at the strip even where a small tributary comes close.
export function bankAccess(x,z){
 const u=x-strip.centerX,v=z-strip.centerZ;
 return Math.abs(u*s-v*c)<strip.lengthM*.5+18&&Math.abs(u*c+v*s)<strip.widthM*.5+20||
  isBjorliApronArea(x,z)||isMappedVegetationExclusion(x,z);
}

// Every root gets its own stream. A changed contact on the rendered
// terrace can remove that individual without reseeding its neighbours.
function generator(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Narrow fans of blades with independent direction, arch and colour.
// Draw two or three tapered fans instead of one wide sheet. Each has its
// own point of contact, and droops through a different angle in profile.
function rush(out,x,y,z,nx,nz,h,dry,random){
 const phase=6.283*random(),warm=dry*.52+random()**4*.36;
 const shoots=h<.32?2:3;
 for(let j=0;j<shoots;j++){
  const a=phase+j*turn+random()*.59,c=Math.cos(a),s=Math.sin(a);
  const reach=h*(.14+.33*j+.29*random()),rise=h*(.93-.19*j+.41*random());
  const dx=reach*c-.19*h*nx,dz=reach*s-.19*h*nz;
  const width=h*(.16+.17*random()),twist=width*(random()-.5);
  const straw=warm+.13*random(),light=.86+.35*random();
  const r=(.109+.21*straw)*light,g=(.205+.122*straw)*light,b=(.044+.086*straw)*light;
  const rx=x+.03*c,rz=z+.03*s,k=out.positions.length/3;
  out.vertex(rx,y-.057,rz,.27*r,.26*g,.23*b,.5,0);
  for(const side of [-1,1]){
   const t=.32+.28*random(),bow=h*(.08+.094*j);
   const lum=.55+.47*t+.14*side;
   out.vertex(rx+t*dx-side*s*width,y+t*rise+bow+side*twist,rz+t*dz+side*c*width,
    r*lum,g*lum,b*lum,.5+.47*side,.48+.21*side*twist/width);
  }
  out.vertex(rx+dx,y+rise,rz+dz,r*1.62,g*1.44,b*1.18,.5,.88);
  out.indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
}

// A willow shoot has a raised midrib, paired but staggered lateral
// sprays, and a second, shorter shoot growing from the same joint.
// Tuck the outermost leaves downwards and lighten the growing tips.
// Ten vertices and eight triangles per fork, sharing the central joint.
function osier(out,x,y,z,nx,nz,h,low,random){
 const phase=6.283*random(),warm=random();
 const n=low?3:4+Math.floor(random()*3);
 const red=.079+.067*warm,green=.173+.067*warm,blue=.085-.047*warm;
 for(let i=0;i<n;i++){
  const a=phase+i*turn+random()*.52,c=Math.cos(a),s=Math.sin(a);
  const reach=h*(low?.75+.43*random():.2+.75*random());
  const dx=c*reach-.27*h*nx,dz=s*reach-.27*h*nz;
  const dy=(low?.58:1)*h*(.65+.56*random());
  const width=h*(.143+.137*random()),light=.77+.52*random();
  const k=out.positions.length/3,base=y-.085;
  const t=.34+.16*random(),bx=x+dx*t*.74,by=base+dy*t+.15*h,bz=z+dz*t*.74;
  const vertex=(u,v,w,l,p,q)=>out.vertex(u,v,w,red*l*light,green*l*light,blue*l*light,p,q);
  vertex(x,base,z,.31,.5,0);
  vertex(bx,by,bz,.76,.5,.42);
  vertex(x+dx,base+dy,z+dz,1.48,.5,.98);
  for(const side of [-1,1]){
   const u=side*width*(.69+.43*random()),v=.58+.25*random();
   const start=out.positions.length/3;
   vertex(bx-s*u,by-h*(.07+.16*random()),bz+c*u,.53+.17*random(),.5+.48*side,.33);
   vertex(x+v*dx-s*u*.68,base+dy*v+h*(.04+.17*random()),z+v*dz+c*u*.68,
    .86+.33*random(),.5+.42*side,.72);
   if(side<0)out.indices.push(k,start,k+1,k+1,start,start+1,k+1,start+1,k+2);
   else out.indices.push(k,k+1,start,k+1,start+1,start,k+1,k+2,start+1);
  }
  const fork=(i%2?1:-1)*(.23+.44*random())*h;
  const ux=dx*.38-s*fork,uz=dz*.38+c*fork,uy=h*(.12+.37*random());
  for(const side of [-1,1]){
   const w=side*width*.68;
   vertex(bx+ux*.51+c*w,by+uy*.55+h*(.04+.09*side),bz+uz*.51+s*w,
    .84+.21*side,.5+.49*side,.47);
  }
  vertex(bx+ux,by+uy,bz+uz,1.42,.5,.98);
  out.indices.push(k+1,k+7,k+8,k+8,k+7,k+9);
 }
}

// Overlapping patches leave gaps on the exposed face. Two broken lines
// across the upper terrace connect the mineral slope to the forest floor.
// These are visual habitat proxies, not a species inventory or water gauge.
export function plantRaumaBank(grass,shrubs,ground,point,px,pz,level,green,gravelly){
 const {nx,nz,step,x,z}=point;
 const shelter=.5+.27*Math.sin(.141*x+.227*z)+.23*Math.cos(.371*x-.292*z);
 const growth=.34+.4*green+.5*shelter;
 for(let band=0;band<5;band++){
  const seed=point.seed^Math.imul(band+1,0x9e3779b9);
  const random=generator(seed);
  const wet=band===0,high=band>1;
  const chance=(wet?.88-.46*gravelly:high?.84:.93)*growth;
  if(random()>chance)continue;
  const depth=wet?.32+random()*1.26:band*1.06+.57+random()*(high?2.64:1.17);
  const along=(random()-.5)*step,lean=random()-.5;
  const shoots=Math.floor(.49+step*(1.6+1.6*random()));
  const bush=!wet&&random()<.36+.43*shelter;
  const height=.21+.58*random()+.21*green;
  for(let i=0;i<shoots;i++){
   const rng=generator(seed^Math.imul(i+1,0x85ebca6b));
   const span=(rng()-.5)*2.78;
   const d=depth+span*lean+(rng()-.5)*1.17,u=along+span;
   const ex=px+nx*d+nz*u,ez=pz+nz*d-nx*u;
   const y=ground(ex,ez);
   if(y==null||y<level+.025||y>level+6.8||bankAccess(ex,ez))continue;
   const dry=smoothstep(y-level,.14,2.95);
   const scale=.48+.57*rng()-.16*Math.abs(span);
   const h=Math.max(.18,height*scale*(1-.22*dry));
   rush(grass,ex,y,ez,nx,nz,h,dry,rng);
   if(bush&&i<2&&y>level+.26){
    const low=i===1||rng()<.39;
    const size=low?.32+.41*rng():.79+1.11*rng();
    osier(shrubs,ex,y,ez,nx,nz,size,low,rng);
   }
  }
 }
}
