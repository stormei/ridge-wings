import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundGeometry} from './airfield/ground.js';
import {buildingBox} from './building-finish.js';

// Site-relative batches share the current departure or arrival frame.
export function transportRoot(name,owner){
 const root=new GroundPart();
 root.name=name;
 if(owner)attachTransport(owner,root);
 return root;
}
export function attachTransport(owner,root){
 (owner.transportParts??=[]).push(root);
 root.ownerList='transportParts';
 root.parent=owner;
}

export function instances(root,name,geometry,material,capacity,painted=false,dynamicColors=painted){
 const part=new GroundPart(geometry,material);
 part.name=name;
 part.count=0;
 part.visible=false;
 part.instances={array:new Float32Array(capacity*16),version:0};
 if(painted){
  part.instances.colors=new Float32Array(capacity*4);
  part.instances.dynamicColors=dynamicColors;
 }
 root.add(part);
 return part;
}
export function place(part,index,matrix,color){
 matrix.copyToArray(part.instances.array,index*16);
 if(color){
  color.toArray(part.instances.colors,index*4);
  part.instances.colors[index*4+3]=1;
 }
}
export function publish(part,count){
 part.visible=count>0;
 part.count=count;
 part.instances.version++;
}

const cube=buildingBox();
const point=new Vector3(),normal=new Vector3();
// Assemble templates in local metres once. Keep sharp faces and smooth
// wheel treads separate, without temporary scene meshes or material groups.
export class TransportBatch {
 positions=[];normals=[];indices=[];
 box(w,h,d,x,y,z,rotation){
  const {position:p,normal:n}=cube.attributes,start=this.positions.length/3;
  for(let i=0;i<p.count;i++){
   point.set(Math.fround(p.getX(i)*w),Math.fround(p.getY(i)*h),Math.fround(p.getZ(i)*d));
   normal.set(n.getX(i),n.getY(i),n.getZ(i));
   if(rotation){
    point.applyRotationQuaternionInPlace(rotation);
    normal.applyRotationQuaternionInPlace(rotation);
   }
   this.positions.push(x+Math.fround(point.x),y+Math.fround(point.y),z+Math.fround(point.z));
   this.normals.push(normal.x,normal.y,normal.z);
  }
  for(const i of cube.index.array)this.indices.push(start+i);
 }
 axle(radius,width,sides,x,y,z,axis){
  const rotation=Quaternion.RotationAxis(axis,Math.PI/2);
  const vertex=(angle,end,cap,centre=false)=>{
   const s=Math.sin(angle),c=Math.cos(angle),r=centre?0:radius;
   point.set(Math.fround(s*r),Math.fround(end*width/2),Math.fround(c*r)).applyRotationQuaternionInPlace(rotation);
   if(cap)normal.set(0,end,0);else normal.set(s,0,c);
   normal.applyRotationQuaternionInPlace(rotation);
   this.positions.push(x+point.x,y+point.y,z+point.z);
   this.normals.push(normal.x,normal.y,normal.z);
  };
  const start=this.positions.length/3,step=2*Math.PI/sides;
  for(const end of [1,-1])for(let i=0;i<sides;i++)vertex(i*step,end,false);
  for(let i=0;i<sides;i++){
   const a=start+i,b=start+(i+1)%sides;
   this.indices.push(a,a+sides,b,b,a+sides,b+sides);
  }
  for(const end of [1,-1]){
   const center=this.positions.length/3;
   vertex(0,end,true,true);
   for(let i=0;i<sides;i++)vertex(i*step,end,true);
   for(let i=0;i<sides;i++){
    const a=center+1+i,b=center+1+(i+1)%sides;
    this.indices.push(center,end>0?a:b,end>0?b:a);
   }
  }
 }
 finish(){return groundGeometry(this.positions,{indices:this.indices,normals:this.normals});}
}
