import * as T from 'three';

// Bake static parts into one vertex-coloured mesh per site. Positive heading
// rotates the local X axis toward south, matching the ENLB vector extract.
const up=new T.Vector3(0,1,0);
const rock=new T.IcosahedronGeometry(1),cube=new T.BoxGeometry(),spire=new T.ConeGeometry(1,1,8);
rock.setIndex(Array.from({length:rock.attributes.position.count},(_,i)=>i));
export function landmarkGeometry(){
 const uv=[],grade=[],xyz=[],rgb=[],color=new T.Color(),matrix=new T.Matrix4();
 const scale=new T.Vector3(),rotation=new T.Quaternion(),point=new T.Vector3();
 function part(geometry,centre,w,h,d,q,tint){
  matrix.compose(centre,q,scale.set(w,h,d));
  color.setHex(tint);
  const pos=geometry.attributes.position;
  for(const i of geometry.index.array){
   point.fromBufferAttribute(pos,i).applyMatrix4(matrix);
   xyz.push(point.x,point.y,point.z);
   rgb.push(color.r,color.g,color.b);
  }
 }
 function box(p,w,h,d,angle,tint){
  part(cube,p,w,h,d,rotation.setFromAxisAngle(up,-angle),tint);
 }
 function beam(a,b,width,depth,tint){
  const forward=new T.Vector3().subVectors(b,a),length=forward.length();
  if(length<.001)return;
  forward.normalize();
  const side=forward.clone().cross(up);
  if(side.lengthSq()<1e-9)side.set(0,0,1);
  side.normalize();
  rotation.setFromRotationMatrix(matrix.makeBasis(forward,side.clone().cross(forward),side));
  part(cube,new T.Vector3().lerpVectors(a,b,.5),length,depth,width,rotation,tint);
 }
 function finish(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  if(uv.length){
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setAttribute('riverSlope',new T.Float32BufferAttribute(grade,1));
  }
  g.computeVertexNormals();
  return g;
 }
 function quad(a,b,c,d,tint){
  color.setHex(tint);
  for(const p of [a,b,c,a,c,d]){
   xyz.push(p.x,p.y,p.z);
   uv.push(p.crossStream,p.station);
   grade.push(p.grade);
   rgb.push(color.r,color.g,color.b);
  }
 }
 function triangle(a,b,c,tint){
  color.setHex(tint);
  for(const p of [a,b,c]){
   xyz.push(p.x,p.y,p.z);
   rgb.push(color.r,color.g,color.b);
  }
 }
 return {box,beam,finish,quad,triangle,
  boulder(p,r,a,tint){part(rock,p,r,.65*r,1.35*r,rotation.setFromEuler(new T.Euler(.25,a,.12)),tint);},
  cone(p,r,h,tint){part(spire,p,r,h,r,rotation.identity(),tint);}};
}

export function timberBuilding(g,centre,angle,kind){
 const church=kind!=='station',lesja=kind==='lesja';
 const w=church?9.1:11,length=church?16:22,h=church?6:7;
 const wall=church?0xede6d6:0xa15336,roof=lesja?0x553e39:0x383d42;
 const c=Math.cos(angle),s=Math.sin(angle);
 const p=(x,y,z)=>new T.Vector3(centre.x+x*c-z*s,centre.y+y,centre.z+x*s+z*c);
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
