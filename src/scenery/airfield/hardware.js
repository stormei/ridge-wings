import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {groundGeometry,linear,smoothstep,GroundPart,groundStyle} from './ground.js';
import {Vector3,Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {buildingBox} from '../building-finish.js';

// Airfield parts use counterclockwise front faces in the right-handed world.
export function cylinder(top,bottom,height,tessellation){
 const {positions,normals,indices,uvs}=CreateCylinderVertexData({
  diameterTop:2*top,diameterBottom:2*bottom,height,tessellation
 });
 for(let i=0;i<indices.length;i+=3){
  const first=indices[i];indices[i]=indices[i+1];indices[i+1]=first;
 }
 return groundGeometry(positions,{normals,indices,uv:uvs});
}

export function hoop(radius,tube,rings,sides){
 const p=[],indices=[],normals=[];
 for(let i=0;i<sides;i++)for(let j=0;j<rings;j++){
  const a=i*2*Math.PI/sides,b=j*2*Math.PI/rings,r=radius+tube*Math.cos(b);
  p.push(r*Math.cos(a),r*Math.sin(a),tube*Math.sin(b));
  normals.push(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b));
  const k=i*rings,l=((i+1)%sides)*rings,n=(j+1)%rings;
  indices.push(k+j,l+j,l+n,k+j,l+n,k+n);
 }
 return groundGeometry(p,{normals,indices});
}


const cube=buildingBox();
export function pose(x,y,z,q=Quaternion.Identity(),scale=Vector3.One()){
 return Matrix.Compose(scale,q,new Vector3(x,y,z));
}
export function block(w,h,d){
 return groundGeometry(cube.attributes.position.array.map((v,i)=>v*[w,h,d][i%3]),
  {indices:cube.index.array,uv:cube.attributes.uv.array});
}
export function equipmentPart(geometry,style){
 const mesh=new GroundPart(geometry,groundStyle(style));
 mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}

// Bake local pieces once. The inverse transpose preserves smooth surface
// normals on nonuniform scales. Painted faces occupy the upper atlas half.
export class EquipmentBatch {
 positions=[];colors=[];normals=[];indices=[];uv=[];
 constructor(ambient,ceiling,atlas=false){
  Object.assign(this,{ambient,ceiling,atlas});
 }
 append(g,matrix,tint,print=false){
  const {position,normal,uv}=g.attributes,base=this.positions.length/3;
  const p=new Vector3(),n=new Vector3(),color=linear(tint);
  const inverse=Matrix.Transpose(Matrix.Invert(matrix));
  for(let i=0;i<position.count;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(position.getX(i),position.getY(i),position.getZ(i),matrix,p);
   Vector3.TransformNormalFromFloatsToRef(normal.getX(i),normal.getY(i),normal.getZ(i),inverse,n);
   n.normalize();
   this.positions.push(p.x,p.y,p.z);
   this.normals.push(n.x,n.y,n.z);
   if(tint!==undefined){
    const k=this.ambient+(1-this.ambient)*smoothstep(p.y,0,this.ceiling);
    this.colors.push(color.r*k,color.g*k,color.b*k);
   }
   if(this.atlas)this.uv.push(print?uv.getX(i):.25,print?.5+.5*uv.getY(i):.25);
  }
  for(const i of g.index.array)this.indices.push(base+i);
 }
 box(tint,x,y,z,w,h,d,angle=0){
  this.append(cube,pose(x,y,z,Quaternion.RotationAxis(Vector3.Forward(),angle),new Vector3(w,h,d)),tint);
 }
 finish(){
  const {positions,indices,normals,colors,uv}=this;
  return groundGeometry(positions,{indices,normals,colors:colors.length?colors:null,uv:uv.length?uv:null});
 }
}
