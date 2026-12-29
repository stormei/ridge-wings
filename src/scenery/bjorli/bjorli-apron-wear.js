import {m74,m75,m76} from './field-features.js';
import {shelterCentre} from './club-shelter.js';
import * as THREE from 'three';
import {apronSides} from './bjorli-apron-height.js';

function randomStream(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const smooth=t=>t*t*(3-2*t);
function noiseField(random,nx,nz){
 const stride=nx+1,grid=Float32Array.from({length:stride*(nz+1)},()=>random()-.5);
 return (u,v)=>{
  const x=u*nx,z=v*nz,i=Math.floor(x),j=Math.floor(z),k=j*stride+i;
  const a=smooth(x-i),b=smooth(z-j);
  return (grid[k]*(1-a)+grid[k+1]*a)*(1-b)+(grid[k+stride]*(1-a)+grid[k+stride+1]*a)*b;
 };
}

// R stores weathering, G dry margins, B local fine aggregate. Coordinates are
// unique across the pavement so touchdown streaks never repeat down the strip.
function* wearRows(w,h,runway){
 const random=randomStream(runway?8129:57129);
 const broad=noiseField(random,runway?4:9,runway?75:8);
 const mottling=noiseField(random,runway?18:53,runway?340:47);
 const streaks=noiseField(random,runway?112:165,runway?70:114);
 const pixels=new Uint8ClampedArray(w*h*4);
 for(let j=0;j<h;j++){
  const v=(j+.5)/h,along=Math.min(v,1-v)*850;
  const [left,right]=apronSides(10+v*59);
  const touchdown=Math.min(1,along/48)*Math.max(0,1-along/240);
  const drift=.12*Math.sin(v*117)+.07*Math.sin(v*47);
  for(let i=0;i<w;i++){
   const u=(i+.5)/w,fine=mottling(u,v),stripes=streaks(u,v);
   const edge=runway?Math.min(u,1-u)*12:Math.min(u*79-46-left,right-u*79+46,v*59);
   const dust=Math.min(1,Math.max(0,1-edge/1.1+.4*fine));
   let tone=202+48*broad(u,v)+29*fine+20*stripes;
   if(runway){
    const x=(u-.5)*12-drift;
    // Uneven light-aircraft wheel paths and a subtler single-wheel track.
    const side=Math.max(0,1-Math.abs(Math.abs(x)-.96)/.68);
    const centre=Math.max(0,1-Math.abs(x)/.45);
    tone-=(side+.48*centre)*(.14+touchdown)*(63+92*stripes+27*fine);
    if(Math.abs(x)>3.8)tone-=9;
   }
   const k=(j*w+i)*4;
   pixels[k]=tone+22*(random()-.5)-22*dust;
   pixels[k+1]=dust*210;
   pixels[k+2]=random()*255;
   pixels[k+3]=255;
  }
  if((j+1)%16===0)yield;
 }

 // Restrict the work to the footprint of each patch and narrow crack.
 function darken(x,y,amount){
  if(x>=0&&x<w&&y>=0&&y<h)pixels[(y*w+x)*4]-=amount;
 }
 for(let p=0;p<(runway?12:7);p++){
  const x=Math.floor(random()*w),y=Math.floor(random()*h);
  const width=Math.ceil(w*(runway?.04:.023)*(1+random()));
  const height=Math.ceil(h*(runway?.003:.025)*(1+random()));
  for(let j=0;j<height;j++){
   const offset=Math.floor(j*.08+random()*1.4);
   for(let i=0;i<width;i++)darken(x+i+offset,y+j,45+random()*10);
  }
 }
 for(let p=0;p<(runway?90:42);p++){
  let x=random()*w,y=random()*h,angle=random()*Math.PI*2;
  const steps=10+Math.floor(random()*(runway?w*.48:w*.14));
  for(let i=0;i<steps;i++){
   angle+=(random()-.5)*.54;
   x+=Math.cos(angle);y+=Math.sin(angle);
   darken(Math.floor(x),Math.floor(y),36+random()*54);
  }
 }
 if(!runway&&m74)applyClubWear(pixels,w,h);
 return new Uint8Array(pixels.buffer);
}
function wearPixels(w,h,runway){
 const rows=wearRows(w,h,runway);
 let step;
 do{step=rows.next();}while(!step.done);
 return step.value;
}

// Begin outside the resident radius. Keep exactly the synchronous generator's
// random stream and row order, yielding between strips of the same texture.
const clock=()=>performance.now();
export function arrivalWear(paint,verge,banks,equipment){
 const size=m76?1024:512;
 const pending=[['runway',wearRows(256,4096,true)],['apron',wearRows(size,size,false)]];
 if(paint)pending.push(['lettering',paint]);
 if(banks)pending.push(['banks',banks]);
 if(verge)pending.push(['verge',verge]);
 if(equipment)pending.push(['equipment',equipment]);
 const pixels={};
 return {pixels,step(now=clock){
  if(!pending.length)return;
  const stop=now()+1.25;
  const [key,rows]=pending[0];
  do{
   const next=rows.next();
   if(next.done){pixels[key]=next.value;pending.shift();return;}
  }while(now()<stop);
 }};
}

export function createApronWearPixels(size=512){return wearPixels(size,size,false);}
function wearTexture(w,h,runway,prepared){
 const texture=new THREE.DataTexture(prepared??wearPixels(w,h,runway),w,h);
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.magFilter=THREE.LinearFilter;texture.anisotropy=8;texture.needsUpdate=true;
 return texture;
}
export function createApronWearTexture(prepared){const size=m76?1024:512;return wearTexture(size,size,false,prepared);}
export function createRunwayWearTexture(prepared){return wearTexture(256,4096,true,prepared);}

// Stamp diffuse occlusion and wheel paths in local metres into the same
// wear channel used by the pavement shader. Leave aggregate and dust intact.
export function applyClubWear(pixels,w,h){
 function shade(x,z,rx,rz,strength){
  const u=(x+46)*w/79,v=(z-10)*h/59,a=rx*w/79,b=rz*h/59;
  for(let j=Math.max(0,Math.floor(v-b));j<Math.min(h,v+b);j++){
   for(let i=Math.max(0,Math.floor(u-a));i<Math.min(w,u+a);i++){
    const d=Math.max(0,1-((i+.5-u)/a)**2-((j+.5-v)/b)**2);
    const k=(j*w+i)*4;
    pixels[k]=Math.max(0,pixels[k]-strength*smooth(d));
   }
  }
 }
 if(m76){
  // Individual feet retain a contact core under diffuse skies.
  for(const x of [-27.15,-22.85])for(const z of [23.35,26.65])shade(x,z,.49,.44,143);
  for(const x of [16,20,24])shade(x+.16,24.82,.33,.39,122);
  for(const x of [-29,-24])for(const side of [-1,1])shade(x+side*.65,32,.24,1.09,98);
 }
 if(m75){
  for(const x of [-16.9,-14.9])shade(x,12,.51,.46,133);
  shade(-15.9,12,2.1,.75,38);
  for(const [x,z] of [[-25,24.93],[-24.65,26.77],[-23.61,26.48]])shade(x,z,.56,.36,82);
 }
 shade(shelterCentre.x,shelterCentre.z,3.8,3,89);
 for(const x of [16,20,24]){
  shade(x,19,1.65,7.4,98);
  for(const side of [-1,1]){
   shade(x+side*.93,18.4,.38,.78,105);
   for(let i=0;i<72;i++){
    const t=i/72;
    shade(x+side*.93-5*t*t,18.4+12*t,.22,.28,18*(1-t));
   }
  }
 }
 for(const z of [12.2,15.5,19.1]){
  shade(-24.8,z,3.6,1.68,85);
  for(const side of [-1,1])for(let i=0;i<70;i++){
   const t=i/70;
   shade(-24.6+10*t,z+.74*side+3*t*t,.27,.26,21*(1-t));
  }
 }
 for(const x of [-29,-24])shade(x,32,1.9,1.4,70);
 for(let x=-12;x<13;x+=.45)shade(x,10,.95,1.8,33);
}
