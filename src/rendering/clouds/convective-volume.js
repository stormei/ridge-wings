import {sourceCloudDepthFraction} from './thermal-cloud-field.js';

// World-aligned R8 water content. Allocate more slices near condensation
// where even shallow sheets must survive. The shader uses v = h*(2-h).
export const convectionSlices=20;
const levels=Float32Array.from({length:convectionSlices},(_,k)=>1-Math.sqrt(1-(k+.5)/convectionSlices));

export function createConvectiveVolume(size=192,span=19000){
 const plane=size*size,bytes=new Uint8Array(plane*convectionSlices);
 const scale=size/span;
 function update(sources,focus,depth,bounds){
  const left=Math.round(focus.x*scale)-size/2,back=Math.round(focus.z*scale)-size/2;
  bounds.set(left/scale,back/scale,1/span,1/span);
  bytes.fill(0);
  let count=0;
  for(const source of sources){
   const amount=Math.min(1,source.cloud??0);
   if(!(amount>=.015))continue;
   const fraction=sourceCloudDepthFraction(source,depth);
   if(!(fraction>0))continue;
   const x=source.x*scale-left-.5,z=source.z*scale-back-.5;
   const r=Math.max(280,Math.min(1500,source.cloudRadius??source.radius*3.4))*scale;
   const aspect=Math.min(1.9,Math.max(1,source.cloudAspect??1));
   const dx=(source.cloudShear?.x??0)*scale,dz=(source.cloudShear?.z??0)*scale;
   const margin=r*aspect*2.6+Math.max(Math.abs(dx),Math.abs(dz));
   if(x< -margin||x>size+margin||z< -margin||z>size+margin)continue;
   count++;
   const ca=Math.cos(source.cloudAngle??0),sa=Math.sin(source.cloudAngle??0);
   let seed=Math.floor((source.cloudLobe??.5)*4294967295);
   const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const supply=Math.max(0,Math.min(1,source.cloudSupply??amount));
   const fresh=Math.min(1,supply/(.12+amount));
   // A fed column concentrates along a rising ridge. A remnant keeps a
   // lower, spread-out shelf. Never move the condensation footprint.
   const vigor=.46+.37*fresh+.17*rand();
   const side=rand()<.5?-1:1,offset=side*(.12+.43*rand());
   const bend=(rand()-.5)*.54;
   // A single condensation footprint feeds the whole crown. In a
   // column following the shear, density can only fall with height.
   // Vary the position and width of the rising ridge along the bank.
   const crest=.35+.25*rand(),skew=(rand()-.5)*.68;
   const spread=.83+.21*rand(),apron=.19+.19*rand();
   // A broad secondary ridge grows from the same shelf on the
   // opposite side. Height varies across the footprint, never by slice.
   const branch=.54+.31*rand(),tilt=side*(.25+.54*rand());
   const radiusX=r*aspect,radiusZ=r*spread;
   const extentX=Math.sqrt((ca*radiusX)**2+(sa*radiusZ)**2);
   const extentZ=Math.sqrt((sa*radiusX)**2+(ca*radiusZ)**2);
   const ax=ca/radiusX,az=sa/radiusX,bx=-sa/radiusZ,bz=ca/radiusZ;
   for(let k=0;k<convectionSlices;k++){
    const y=levels[k]/fraction;
    if(y>=vigor)break;
    const x0=x+y*dx,z0=z+y*dz;
    const x1=Math.max(0,Math.ceil(x0-extentX)),x2=Math.min(size-1,Math.floor(x0+extentX));
    const z1=Math.max(0,Math.ceil(z0-extentZ)),z2=Math.min(size-1,Math.floor(z0+extentZ));
    const height=y/vigor;
    for(let j=z1;j<=z2;j++){
     const row=j*size+k*plane;
     let u=(x1-x0)*ax+(j-z0)*az,v=(x1-x0)*bx+(j-z0)*bz;
     for(let i=x1;i<=x2;i++,u+=ax,v+=bx){
      const rim=1-u*u-v*v;
      if(rim<=0)continue;
      const cross=v-bend-skew*u*(1-u*u);
      const along=(u-offset+.28*cross)/crest;
      const head=Math.max(0,1-along*along-cross*cross*(2.4+side*u));
      const shoulder=u+offset*.72-tilt*v;
      const flank=v+bend*.8+skew*u;
      const spur=branch*Math.max(0,1-shoulder*shoulder*5.8-flank*flank*3.2);
      const top=apron*rim+(1-apron)*Math.max(head,spur);
      if(top<=height)continue;
      const t=Math.min(1,1.45*rim,(top-height)*4.2);
      // Union of distinct sources without adding water above either top.
      bytes[row+i]+=Math.round((255-bytes[row+i])*amount*t*(1.6-.6*t));
     }
    }
   }
  }
  return count;
 }
 return {bytes,update};
}
