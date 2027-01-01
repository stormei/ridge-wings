import {smoothstep} from '../airfield/ground.js';
import {materialExtent} from './te3-trial.js';

// New deposits remain strictly inside the square, including the long
// shingle tongues. Thin entire clusters at the margin rather than shrinking
// individual stones. Selection is independent of cell order and camera.
export function useRiverSlabs({x,z,seed,lake}){
 if(lake)return false;
 const border=materialExtent-Math.max(Math.abs(x),Math.abs(z));
 const choice=(Math.imul(seed,0x85ebca6b)>>>0)/4294967296;
 return choice<smoothstep(border,16,52);
}

// Broken plates have a tilted top plane, a chipped bevel and a broken
// shoulder on the largest exposed edges. Correlate the fracture
// direction, tint and cant within a group. WeatheredStone provides fine
// mineral bands and face normals on the existing opaque gravel batch.
function plate(out,ground,x,y,z,r,level,angle,cant,tint,warm,random,contacts){
 const c=Math.cos(angle),s=Math.sin(angle);
 const width=.41+.44*random(),height=r*(.23+.38*random());
 const layers=r>.68?4:3,sides=5+Math.floor(3*random());
 const split=.24+.35*random(),skew=(random()-.5)*.52;
 const shear=.58+.42*random(),phase=random()*6.283;
 const start=out.vertex(x,y+height,z,tint*(1+warm),tint,tint*(.99-warm));
 for(let k=0;k<sides;k++){
  const a=phase+Math.PI*2*(k+.22*random())/sides;
  const u=Math.cos(a),v=Math.sin(a);
  // Clip diagonally opposed faces on a rectangular section. Keep the
  // radial ordering monotone so the bevel never turns inside-out.
  const reach=r*(.74+.25*random())/Math.max(Math.abs(u),Math.abs(v),Math.abs(.57*u+shear*v));
  const l=reach*(u+v*skew),w=reach*v*width,dx=l*c-w*s,dz=l*s+w*c;
  const shade=tint*(.73+.39*random()),lip=.39+.36*random();
  const rim=height*Math.max(.36,.91+cant*l/r+.39*(random()-.5));
  // A slab crossing the talus sinks into the uphill side. Carry the
  // downhill bevel towards the ground to avoid tall straight cliff faces.
  const surface=ground(x+dx,z+dz)??y;
  const slope=Math.min(.14*r,(surface-y)*.76);
  const foot=Math.min(y-.31*r,surface-.18*r);
  function point(f,py,albedo){
   const wet=1-smoothstep(py-level,.015,.42);
   const light=albedo*shade*(1-.49*wet);
   out.vertex(x+dx*f,py,z+dz*f,light*(1+warm),light,light*(.95-warm+.14*wet));
  }
  point(lip,y+rim+slope*lip,1.13);
  point(.84,y+rim*(.48+.28*random())+.82*slope,.89);
  if(layers===4)point(.99,y+rim*split+slope,.67);
  point(1,foot,.19);
  const i=start+1+k*layers,j=start+1+(k+1)%sides*layers;
  out.indices.push(start,j,i);
  for(let m=0;m<layers-1;m++)out.indices.push(i+m,j+m,j+m+1,i+m,j+m+1,i+m+1);
 }
 if(r>.38&&y>level-.19)contacts.push({x,z,r,c,s,width,level});
}

// Stream-worn fragments use a short, asymmetric ridge and a buried heel.
// Their long axes lie roughly parallel to the local grain of the deposit.
function cobble(out,x,y,z,level,r,angle,tint,random){
 const dx=r*Math.cos(angle),dz=r*Math.sin(angle);
 const h=r*(.31+.49*random()),w=.39+.46*random();
 const light=tint*(.51+.49*smoothstep(y+h-level,-.02,.32));
 const start=out.vertex(x-.21*dx,y+h,z-.21*dz,light,light,light*.94);
 // Shorter than a hand span, keep a rough triangular edge on the toe
 // instead of retaining a complete sidewall hidden by the shingle.
 const small=r<.132,sides=small||r>.19?5:4;
 for(let i=0;i<sides;i++){
  const a=Math.PI*2*(i+.18*random())/sides;
  const u=Math.cos(a),v=w*Math.sin(a),px=x+dx*u-dz*v,pz=z+dz*u+dx*v;
  const tone=light*(.58+.4*random());
  if(small){
   out.vertex(px,y-.39*r,pz,.34*tone,.32*tone,.29*tone);
   out.indices.push(start,start+1+(i+1)%sides,start+1+i);
   continue;
  }
  out.vertex(px,y+h*(.12+.34*random()),pz,tone*1.05,tone,tone*.94);
  out.vertex(px,y-.73*r,pz,.14,.14,.13);
  const j=start+1+2*i,k=start+1+2*((i+1)%sides);
  out.indices.push(start,k,j,j,k,k+1,j,k+1,j+1);
 }
}

// Sort smaller chips into tapering downstream tails, with occasional
// jointed slabs on steep cuts. No additional textures, draw or physics.
export function riverDeposit(out,contacts,ground,point,channel,px,pz,level,gravelly,bankRise,random){
 const {nx,nz,step}=point;
 let seed;
 const facets=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const steep=smoothstep(bankRise,.8,2.6);
 const streamSign=nz*channel.dx-nx*channel.dz<0?-1:1;
 const bedding=Math.atan2(-nx,nz)+.41*Math.sin(channel.station*.068);
 // Irregular lines of toe rubble collect at the base of fresh cuts.
 const groups=Math.floor(step*(.38+.61*gravelly+.26*steep)+random());
 for(let n=0;n<groups;n++){
  const u=(random()-.5)*step,d=random()**1.41*(4.15-.8*steep)-.94;
  const angle=bedding+(random()-.5)*1.25,cant=(random()-.5)*.98;
  const tint=.61+.71*random(),warm=.19*random()-.078;
  const size=.2+random()**1.86*(1.17+.44*steep);
  const count=5+Math.floor(random()*4);
  for(let i=0;i<count;i++){
   const tail=i/count;
   const r=i===0?size:(.11+size*(.28+.24*random()))*(1-.8*tail);
   const l=u+streamSign*tail*(1.46+size)+(random()-.5)*size;
   const k=d+Math.sin(i*2.41)*(.35+.36*size)+tail*(random()-.96);
   const x=px+nx*k+nz*l,z=pz+nz*k-nx*l,h=ground(x,z);
   // Shape stream is independent of placement, including skipped rocks.
   seed=point.seed^Math.imul(n+1,0x9e3779b1)^Math.imul(i+1,0x85ebca6b);
   if(h==null||h+.72*r<level-.09||h>level+3.5)continue;
   const turn=angle+tail*(facets()-.5)*1.1;
   if(r>.34)plate(out,ground,x,h,z,r,level,turn,cant,tint,warm,facets,contacts);
   else cobble(out,x,h,z,level,r,turn,tint*(.72+.61*facets()),facets);
  }
 }
}
