import {m75,m79} from '../scenery/bjorli/field-features.js';
import * as THREE from 'three';

const smooth=THREE.MathUtils.smoothstep;
const soil=[.125,.093,.052],stone=[.24,.222,.187],leaf=[.072,.141,.031];
const flowers=[[.89,.58,.045],[.79,.75,.61],[.52,.186,.335]];

// Metres from the pavement. Short parallel wheel paths are centred on
// the grass practice line, 14 m from the runway centre.
export function swath(x,z){
 const track=Math.abs(x-8+.12*Math.sin(z*.35));
 if(m75){
  const patch=Math.sin(.81*x+1.17*Math.cos(z*.49))*.11+.07*Math.cos(z*1.52+x*.4);
  return (.48+.52*smooth(track,.12,.48))*(.88+patch);
 }
 return (.48+.52*smooth(track,.12,.48))*(.86+.14*Math.cos(x*3.4));
}

export function flora(seed){
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const p=[],rgb=[];
 function point(x,y,z,col,k){
  p.push(x,y,z);rgb.push(col[0]*k,col[1]*k,col[2]*k);
 }
 function blade(x,z,h,r,w,a,col,light,y=-.008){
  const c=Math.cos(a),s=Math.sin(a);
  point(x-s*w,y,z+c*w,col,.27*light);
  point(x+s*w,y,z-c*w,col,.38*light);
  point(x+c*r,y+h,z+s*r,col,light);
 }
 // Irregular fans give pebbles a crown and soften the dark contact
 // footprint beneath each shrub. Keep the outer ring close to grade.
 function fan(x,z,r,y,h,col,shade,segments=7){
  const rim=[];
  for(let i=0;i<segments;i++){
   const a=i*2*Math.PI/segments,d=r*(.76+.24*rand());
   rim.push([x+d*Math.cos(a),y,z+d*.72*Math.sin(a)]);
  }
  for(let i=0;i<segments;i++){
   point(...rim[i],col,shade);
   point(...rim[(i+1)%segments],col,shade);
   point(x,y+h,z,col,shade*(1.1+.42*rand()));
  }
 }
 for(let i=0;i<390;i++){
  const z=24.8*rand()-12.4,x=.22+.38*rand()+.085*Math.sin(z*2)+.22*rand();
  if(i%4===0)fan(x+.16,z,.08+.25*rand(),.001,.002,soil,.73+.4*rand());
  fan(x,z,.017+.05*rand(),.003,.01+.024*rand(),stone,.48+.69*rand(),5);
 }
 for(let i=0;i<95;i++){
  const x=12+rand()*5,z=rand()*23-11.5,col=flowers[i%3];
  for(let j=0;j<5;j++){
   const u=x+rand()*.42,v=z+rand()*.38,h=.22+rand()*.28;
   blade(u,v,h+.012,0,.013,rand()*6,leaf,1.35);
   fan(u,v,.026+rand()*.023,h,.021,col,.9,5);
   for(let k=0;k<4;k++)blade(u,v,h*.65,.14,.032,rand()*6,leaf,1.2);
  }
 }
 // Low, irregular willow-like clumps beyond the maintained strip.
 for(let i=0;i<6;i++){
  const x=15.3+rand()*1.7,z=rand()*22-11,h=.44+rand()*.67;
  fan(x,z,h,.003,.006,[.052,.06,.022],.68,14);
  for(let j=0;j<155;j++){
   const a=rand()*Math.PI*2,r=rand()*.75;
   const u=x+h*r*Math.cos(a),v=z+h*r*Math.sin(a);
   const top=h*(1-r*r)*(.62+.38*rand());
   blade(u,v,top,.06,.045,a,leaf,.76);
   for(let k=0;k<5;k++)blade(u,v,.09+rand()*.14,.16,.069,a+k*1.4,leaf,.65+rand()*.89,top-.12);
  }
 }
 if(m79){
  // Flowers emerge in clumps between the short cut and the tall fringe.
  // Keep them in the existing wind-sheared near-field batch.
  for(let i=0;i<47;i++){
   const x=.66+rand()**2*10,z=rand()*23-11.5;
   const col=i%5===0?[.76,.82,.69]:i%3?[.96,.62,.025]:[.46,.26,.68];
   for(let j=0;j<9;j++){
    const u=x+rand()*.63,v=z+rand()*.62,h=.145+rand()*.23;
    blade(u,v,h,0,.011,rand()*6,leaf,1.24);
    fan(u,v,.029+rand()*.022,h,.025,col,1.3,5);
    for(let k=0;k<5;k++)blade(u,v,h*.82,.12,.016,k*1.25,leaf,1.28);
   }
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
 return g;
}
