import earcut from 'earcut';
import {Vector2,Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {buildingBox} from './building-finish.js';
import {groundGeometry,GroundPart} from './airfield/ground.js';
import {cylinder} from './airfield/hardware.js';
import {area} from './buildings.js';
import {metricTextureUV} from './landmark-materials.js';

export function planBounds(points){
 const min=new Vector2(Infinity,Infinity),max=new Vector2(-Infinity,-Infinity);
 for(const {x,y} of points){
  min.x=Math.min(x,min.x);min.y=Math.min(y,min.y);
  max.x=Math.max(x,max.x);max.y=Math.max(y,max.y);
 }
 return {min,max};
}

// X/Z footprints, with +Y up. Orient inner walls towards the courtyard.
export function slabGeometry(outline,height,hole=null,roofOnly=false){
 const loops=[outline];
 if(hole)loops.push(hole);
 const p=loops.flat(),xyz=[];
 const ids=earcut(p.flatMap(v=>[v.x,v.y]),hole?[outline.length]:[]);
 const vertex=(v,y)=>xyz.push(v.x,y,v.y);
 for(let i=0;i<ids.length;i+=3){
  const a=p[ids[i]],b=p[ids[i+1]],c=p[ids[i+2]];
  vertex(a,height);vertex(c,height);vertex(b,height);
  if(!roofOnly){vertex(a,0);vertex(b,0);vertex(c,0);}
 }
 if(!roofOnly)for(const loop of loops){
  const reverse=(area(loop)<0)!==(loop===hole);
  for(let i=0;i<loop.length;i++){
   const j=(i+1)%loop.length,a=loop[reverse?j:i],b=loop[reverse?i:j];
   vertex(a,0);vertex(a,height);vertex(b,height);
   vertex(a,0);vertex(b,height);vertex(b,0);
  }
 }
 return groundGeometry(xyz);
}

// Avoid coincident triangles beneath pitched roofs.
export function removeUpwardCaps(geometry){
 const {position,normal,uv}=geometry.attributes,p=[],n=[],t=[];
 const ids=geometry.index.array;
 for(let k=0;k<ids.length;k+=3){
  if(normal.getY(ids[k])>=.99)continue;
  for(let j=k;j<k+3;j++){
   const i=ids[j];
   p.push(position.getX(i),position.getY(i),position.getZ(i));
   n.push(normal.getX(i),normal.getY(i),normal.getZ(i));
   if(uv)t.push(uv.getX(i),uv.getY(i));
  }
 }
 geometry.dispose();
 return groundGeometry(p,{normals:n,uv:uv?t:null});
}

export function squareSpire(radius,height){
 const p=[],half=height/2;
 const rim=i=>[radius*Math.sin(i*Math.PI/2),-half,radius*Math.cos(i*Math.PI/2)];
 for(let i=0;i<4;i++){
  p.push(...rim(i),...rim(i+1),0,half,0,...rim(i+1),...rim(i),0,-half,0);
 }
 return groundGeometry(p);
}

export function circleGeometry(inner,outer,segments){
 const vertices=[];
 const at=(i,r)=>[r*Math.cos(i*2*Math.PI/segments),0,-r*Math.sin(i*2*Math.PI/segments)];
 for(let i=0;i<segments;i++){
  const a=at(i,inner),b=at(i,outer),c=at(i+1,outer),d=at(i+1,inner);
  vertices.push(...a,...b,...c,...a,...c,...d);
 }
 return groundGeometry(vertices);
}

export function wheelGeometry(radius){
 const positions=[],normals=[],indices=[];
 for(let row=0;row<=4;row++)for(let col=0;col<=6;col++){
  const a=col*Math.PI/3,b=row*Math.PI/4,i=row*7+col;
  normals.push(-Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b));
  if(row<4&&col<6){
   if(row)indices.push(i+1,i,i+8);
   if(row<3)indices.push(i,i+7,i+8);
  }
 }
 for(const x of normals)positions.push(x*radius);
 return groundGeometry(positions,{normals,indices});
}

const cube=buildingBox(),up=Vector3.Up();
const yaw=angle=>Quaternion.RotationAxis(up,angle);
// Bake all primitives of a finish in local metres, with one geometry per
// material. Separate faces stay sharp while curved rail normals stay smooth.
export function landmarkBatches(materials){
 const batches=[],point=new Vector3(),normal=new Vector3();
 function add(g,m,x=0,y=0,z=0,angle=0,scale){
  const {position:p,normal:n,uv}=g.attributes;
  const batch=batches[m]??={xyz:[],normals:[],uv:[]};
  const q=typeof angle==='number'?angle&&yaw(angle):angle;
  for(const i of g.index.array){
   point.set(p.getX(i),p.getY(i),p.getZ(i));
   normal.set(n.getX(i),n.getY(i),n.getZ(i));
   if(scale)point.multiplyInPlace(scale);
   if(q){
    point.applyRotationQuaternionInPlace(q);
    normal.applyRotationQuaternionInPlace(q);
   }
   batch.xyz.push(point.x+x,point.y+y,point.z+z);
   batch.normals.push(normal.x,normal.y,normal.z);
   batch.uv.push(uv?.getX(i)??0,uv?.getY(i)??0);
  }
 }
 function box(w,h,d,x,y,z,m=0,angle=0){
  add(cube,m,x,y,z,angle,new Vector3(w,h,d));
 }
 function beam(a,b,r,m){
  const d=b.subtract(a),mid=Vector3.Lerp(a,b,.5),q=Quaternion.Identity();
  const g=cylinder(r,r,d.length(),6);
  // The builder starts its rim at +X. Keep authored beams clocked from +Z.
  Quaternion.FromUnitVectorsToRef(up,d.normalize(),q);
  q.multiplyInPlace(yaw(-Math.PI/2));
  add(g,m,mid.x,mid.y,mid.z,q);
 }
 function finish(root){
  materials.forEach((mat,i)=>{
   const batch=batches[i];
   if(!batch){mat.map?.dispose();mat.dispose();return;}
   const g=groundGeometry(batch.xyz,batch);
   if(mat.map)metricTextureUV(g);
   const part=new GroundPart(g,mat);
   part.name=root.name+' '+i;
   part.castShadow=part.receiveShadow=true;
   root.add(part);
  });
 }
 return {box,beam,add,finish};
}
