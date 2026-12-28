import * as THREE from 'three';
import {createRunwayMarkings} from '../scenery/scenery-surfaces.js';

// Airport-relative metres. Visible terrain rings have a 4 cm depth lift.
// Keep the draw layers close together and independent of JSBSim contact.
export const pavementY=.05,paintY=.055,contactY=.065;

// Preserve the flat runway footprint and UVs. A narrow bevel intersects the
// adjacent ground on all four sides, including the Bjorli terrain cutout.
// PlaneGeometry uses local Z for height before the -90° rotation about X.
export function runwayPavement(width,length){
 const geometry=new THREE.PlaneGeometry(width,length,3,3);
 const {position,uv}=geometry.attributes;
 for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  const i=row*4+col,edgeX=col===0||col===3,edgeZ=row===0||row===3;
  const u=col<2?0:1,v=row<2?1:0;
  position.setXYZ(i,(2*u-1)*(width/2+(edgeX ? .12 : 0)),(2*v-1)*(length/2+(edgeZ ? .12 : 0)),
   edgeX||edgeZ ? -.12 : pavementY);
  uv.setXY(i,u,v);
 }
 return geometry;
}

export function runwayPaint(width,length){
 const geometry=createRunwayMarkings(width,length);
 geometry.translate(0,paintY-geometry.attributes.position.getY(0),0);
 return geometry;
}
