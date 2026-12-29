import {Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {attachGround,GroundPart,groundGeometry,groundStyle} from '../scenery/airfield/ground.js';

// Preserve the 16 meridians and ten latitude bands of the translucent
// reference glider. Each part scales the same indexed unit sphere.
function markerSphere(){
 const points=[],indices=[];
 for(let row=0;row<=10;row++){
  const latitude=Math.PI*(.5-row/10),r=Math.cos(latitude);
  for(let col=0;col<16;col++){
   const angle=col*Math.PI/8;
   points.push(r*Math.cos(angle),Math.sin(latitude),r*Math.sin(angle));
   if(row===10)continue;
   const a=row*16+col,b=row*16+(col+1)%16;
   if(row>0)indices.push(a,b,a+16);
   if(row<9)indices.push(b,b+16,a+16);
  }
 }
 return groundGeometry(points,{indices});
}

export function makeGhost(scene){
 const ghost=attachGround(scene,new GroundPart());
 ghost.name='IGC reference';
 ghost.visible=false;
 // The reference uses yaw, pitch, then bank. Fixed wing tip and fin
 // transforms keep their local Euler order.
 ghost.updateWorld=parent=>{
  const {x,y,z}=ghost.rotation;
  Quaternion.RotationYawPitchRollToRef(y,x,z,ghost.orientation);
  Matrix.ComposeToRef(ghost.scale,ghost.orientation,ghost.position,ghost.local);
  ghost.local.multiplyToRef(parent,ghost.world);
 };
 const geometry=markerSphere();
 const skin=groundStyle({unlit:true,color:0x38edf2,transparent:true,opacity:.8});
 function part(x,y,z,w,h,l,angle=0){
  const mesh=new GroundPart(geometry,skin);
  mesh.scale.set(w/2,h/2,l/2);mesh.position.set(x,y,z);mesh.rotation.z=angle;ghost.add(mesh);
 }
 part(0,0,0,.64,.85,7);part(0,.6,-3,.18,1.4,1);part(0,1.22,-3,3,.14,.58);
 for(const side of [-1,1]){
  part(side*4.4,.22,.34,9.3,.18,1.05,side*.04);
  part(side*8.9,.63,.31,.16,.66,.36,-side*.22);
 }
 return ghost;
}
