import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Reprojection} from '../../src/rendering/babylon/reprojection.js';

const offsets=[[-.125,-.375],[.375,-.125],[.125,.375],[-.375,.125]];
const stationary=[0,0];

// Four rotated sub-pixel samples. Jitter the private aircraft projection so
// the flight camera remains untouched for scenery, canopy and picking.
export function cockpitTemporal(){
 const motion=new Reprojection(),model=Matrix.Identity(),projection=Matrix.Identity();
 let phase=0,prevX=0,prevY=0,width=0,height=0;
 return {
  projection,valid:false,
  reset(){this.valid=false;phase=0;},
  advance(camera,anchor,w,h,jitter,enabled=true){
   if(width!==w||height!==h){this.valid=false;width=w;height=h;}
   const [x,y]=enabled?offsets[phase++%4]:stationary;
   jitter.set(x/w,y/h,.5*(prevX-x/w),.5*(prevY-y/h));
   prevX=x/w;prevY=y/h;
   projection.copyFrom(camera.projection);
   projection.m[8]+=prevX;projection.m[9]+=prevY;
   projection.markAsUpdated();
   Matrix.FromArrayToRef(anchor.matrixWorld.elements,0,model);
   return motion.advance(camera.view,projection,model);
  }
 };
}
