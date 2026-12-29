import {groundGeometry,plane} from '../scenery/airfield/ground.js';

// Airport-relative metres. Visible terrain rings have a 4 cm depth lift.
// Keep the draw layers close together and independent of JSBSim contact.
export const pavementY=.05,paintY=.055,contactY=.065;

// Preserve the flat runway footprint and UVs. A narrow bevel intersects the
// adjacent ground on all four sides, including the Bjorli terrain cutout.
// PlaneGeometry uses local Z for height before the -90° rotation about X.
export function runwayPavement(width,length){
 return plane(width,length,3,(position,uv)=>{
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
   const i=row*4+col,edgeX=col===0||col===3,edgeZ=row===0||row===3;
   const u=col<2?0:1,v=row<2?1:0;
   position[3*i]=(2*u-1)*(width/2+(edgeX?.12:0));
   position[3*i+1]=(2*v-1)*(length/2+(edgeZ?.12:0));
   position[3*i+2]=edgeX||edgeZ?-.12:pavementY;
   uv[2*i]=u;
   uv[2*i+1]=v;
  }
 });
}

export function runwayPaint(width,length,height=paintY){
 const p=[],indices=[];
 function rectangle(x,z,w,l){
  const b=p.length/3;
  p.push(x-w/2,height,z-l/2,x-w/2,height,z+l/2,x+w/2,height,z-l/2,x+w/2,height,z+l/2);
  indices.push(b,b+1,b+2,b+2,b+1,b+3);
 }
 for(let z=-length/2+45;z<length/2-30;z+=55)rectangle(0,z,.65,22);
 for(const x of [-width/2+.7,width/2-.7])rectangle(x,0,.22,length);
 return groundGeometry(p,{indices});
}
