import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {buildingBox} from '../building-finish.js';
import {groundGeometry,floats,linear} from '../airfield/ground.js';

// Unroll the templates for flat face normals and per-triangle colour.
const up=Vector3.Up(),cube=buildingBox();
const boxPoints=Array.from(cube.index.array,i=>Vector3.FromArray(cube.attributes.position.array,3*i));
const rock=[],spire=[];
const phi=(1+Math.sqrt(5))/2,vertices=[];
for(const x of [-1,1])for(const y of [-phi,phi]){
 for(const v of [new Vector3(x,y,0),new Vector3(0,x,y),new Vector3(y,0,x)])vertices.push(v.normalize());
}
for(const [i,a] of vertices.entries())for(let j=i+1;j<vertices.length;j++)for(let k=j+1;k<vertices.length;k++){
 const b=vertices[j],c=vertices[k];
 if(Math.max(Vector3.Distance(a,b),Vector3.Distance(a,c),Vector3.Distance(b,c))>1.1)continue;
 if(Vector3.Dot(Vector3.Cross(b.subtract(a),c.subtract(a)),a)>0)rock.push(a,b,c);
 else rock.push(a,c,b);
}
const rim=i=>new Vector3(Math.sin(i*Math.PI/4),-.5,Math.cos(i*Math.PI/4));
for(let i=0;i<8;i++)spire.push(rim(i),rim(i+1),new Vector3(0,.5,0),rim(i+1),rim(i),new Vector3(0,-.5,0));

export function landmarkGeometry(){
 const uv=[],grade=[],xyz=[],rgb=[],point=new Vector3();
 function part(points,centre,w,h,d,q,tint,topTint){
  const color=linear(tint),top=topTint==null?color:linear(topTint);
  for(const v of points){
   point.set(v.x*w,v.y*h,v.z*d).applyRotationQuaternionInPlace(q).addInPlace(centre);
   xyz.push(point.x,point.y,point.z);
   const shade=v.y>0?top:color;
   rgb.push(shade.r,shade.g,shade.b);
  }
 }
 function box(p,w,h,d,angle,tint,topTint){
  part(boxPoints,p,w,h,d,Quaternion.RotationAxis(up,-angle),tint,topTint);
 }
 function beam(a,b,width,depth,tint){
  const forward=b.subtract(a),length=forward.length();
  if(length<.001)return;
  forward.normalize();
  const side=Vector3.Cross(forward,up);
  if(side.lengthSquared()<1e-9)side.set(0,0,1);
  side.normalize();
  const rotation=Quaternion.RotationQuaternionFromAxis(forward,Vector3.Cross(side,forward),side);
  part(boxPoints,Vector3.Lerp(a,b,.5),length,depth,width,rotation,tint);
 }
 function finish(){
  const g=groundGeometry(xyz,{colors:rgb,uv:uv.length?uv:null});
  if(grade.length)g.attributes.riverSlope=floats(grade,1);
  return g;
 }
 function quad(a,b,c,d,tint){
  const color=linear(tint);
  for(const p of [a,b,c,a,c,d]){
   xyz.push(p.x,p.y,p.z);
   uv.push(p.crossStream,p.station);
   grade.push(p.grade);
   rgb.push(color.r,color.g,color.b);
  }
 }
 function triangle(a,b,c,tint){
  const color=linear(tint);
  for(const p of [a,b,c]){
   xyz.push(p.x,p.y,p.z);
   rgb.push(color.r,color.g,color.b);
  }
 }
 return {box,beam,finish,quad,triangle,get count(){return xyz.length/3;},
  boulder(p,r,a,tint){part(rock,p,r,.65*r,1.35*r,Quaternion.RotationAxis(Vector3.Right(),.25).multiply(Quaternion.RotationAxis(up,a)).multiply(Quaternion.RotationAxis(Vector3.Forward(),.12)),tint);},
  cone(p,r,h,tint){part(spire,p,r,h,r,Quaternion.Identity(),tint);}};
}

export function timberBuilding(g,centre,angle,kind){
 const church=kind!=='station',lesja=kind==='lesja';
 const w=church?9.1:11,length=church?16:22,h=church?6:7;
 const wall=church?0xede6d6:0xa15336,roof=lesja?0x553e39:0x383d42;
 const c=Math.cos(angle),s=Math.sin(angle);
 const p=(x,y,z)=>new Vector3(centre.x+x*c-z*s,centre.y+y,centre.z+x*s+z*c);
 function block(x,y,z,a,b,d,color){g.box(p(x,y,z),a,b,d,angle,color);}
 function gable(x,z,l,d,eave,rise){
  block(x,(eave-2)/2,z,l,eave+2,d,wall);
  block(x,-1,z,l+.3,2.9,d+.3,0x858078);
  for(const side of [-1,1]){
   g.beam(p(x,eave+rise,z),p(x,eave-.25,z+side*(d/2+.4)),l+.9,.32,roof);
   // Infill follows the roof rake at both gables.
   for(let i=0;i<12;i++)block(x+side*(l-.2)/2,eave+rise*(i+.5)/12,z,.2,rise/12,d*(1-(i+.5)/12),wall);
  }
 }
 gable(0,0,length,w,h,church?4.7:3.7);
 for(const side of [-1,1])for(let i=-2;i<=2;i++){
  const x=i*(length-4)/4;
  for(const y of church?[3.6]:[2.1,5.1]){
   block(x,y,side*w/2,1.5,church?3.2:1.9,.18,0xfbf4e4);
   block(x,y,side*(w/2+.1),1.19,church?2.9:1.55,.08,0x334551);
   block(x,y,side*(w/2+.15),.09,church?2.9:1.55,.06,0xe8d8bc);
  }
 }
 if(church){
  gable(10,0,5,6,4.5,3.3);
  const x=lesja?-1:-8;
  block(-9,1.8,0,3,5,4,wall);
  block(-10.55,1.5,0,.2,3,1.9,0x603831);
  block(x,10,0,4,7,4,wall);
  for(const side of [-1,1])block(x,12,side*2,1.6,1.7,.15,0x424346);
  block(x,13.5,0,4.7,.5,4.7,roof);
  g.cone(p(x,17.5,0),3.2,8,roof);
  block(x,22,0,.12,2,.12,0xd6af63);
  block(x,22.3,0,1,.12,.12,0xd6af63);
 }else{
  block(0,3.3,-6.5,18,.35,3,roof);
  for(const x of [-8,-4,0,4,8])block(x,1.5,-7.6,.16,3.5,.16,wall);
  for(const x of [-6,6])block(x,10,1,.8,3,.9,0x754638);
 }
}
