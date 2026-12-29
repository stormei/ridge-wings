// Right-handed glTF authoring data. All lengths below are metres except the
// measured axial profiles supplied by the hardware scripts in millimetres.
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import earcut from 'earcut';

const tau=Math.PI*2;
export function hardwareMesh(positions,indices,normals,uvs){
 const data=new VertexData();
 data.positions=Float32Array.from(positions);
 data.indices=indices?Uint16Array.from(indices):Uint16Array.from({length:positions.length/3},(_,i)=>i);
 if(normals)data.normals=Float32Array.from(normals);
 else updateNormals(data);
 if(uvs)data.uvs=Float32Array.from(uvs);
 return data;
}

export function updateNormals(data){
 data.normals=new Float32Array(data.positions.length);
 VertexData.ComputeNormals(data.positions,data.indices,data.normals,{useRightHandedSystem:true});
}

export function orient(from,to){
 return Quaternion.FromUnitVectorsToRef(from,to,new Quaternion());
}
export function rotate(data,q){
 const rotation=Matrix.Identity();
 q.toRotationMatrix(rotation);
 data.transform(rotation);
}

function primitive({positions,normals,indices,uvs}){
 const order=Uint16Array.from(indices);
 for(let i=0;i<order.length;i+=3)[order[i+1],order[i+2]]=[order[i+2],order[i+1]];
 return hardwareMesh(positions,order,normals,uvs);
}
export function block(width,height,depth){
 return primitive(CreateBoxVertexData({width,height,depth}));
}
export function pin(top,bottom,height,tessellation){
 return primitive(CreateCylinderVertexData({diameterTop:top*2,diameterBottom:bottom*2,height,tessellation}));
}

export function turned(profile,sides,scaleX=1,scaleZ=1){
 const p=[],n=[],idx=[],stride=profile.length;
 for(let j=0;j<=sides;j++){
  const angle=tau*j/sides,s=Math.sin(angle),c=Math.cos(angle);
  for(let i=0;i<stride;i++){
   const [height,radius]=profile[i];
   const [y0,r0]=profile[Math.max(i-1,0)],[y1,r1]=profile[Math.min(i+1,stride-1)];
   p.push(radius*s*scaleX/1000,height/1000,radius*c*scaleZ/1000);
   const normal=new Vector3(s*(y1-y0)/scaleX,r0-r1,c*(y1-y0)/scaleZ).normalize();
   n.push(normal.x,normal.y,normal.z);
   if(j&&i){
    const b=j*stride+i-1,a=b-stride;
    idx.push(a,b,a+1,b,b+1,a+1);
   }
  }
 }
 return hardwareMesh(p,idx,n);
}

// Centripetal Catmull-Rom interpolation of measured bend stations.
export function centreline(points){
 function at(t){
  const k=Math.max(0,Math.min(1,t))*(points.length-1);
  const i=Math.min(points.length-2,Math.floor(k)),b=points[i],c=points[i+1];
  const a=points[i-1]??b.scale(2).subtract(c),d=points[i+2]??c.scale(2).subtract(b);
  const h0=Math.sqrt(Vector3.Distance(a,b)),h1=Math.sqrt(Vector3.Distance(b,c)),h2=Math.sqrt(Vector3.Distance(c,d));
  const mix=(p,q,f)=>Vector3.Lerp(p,q,f);
  const x=h1*(k-i),ab=mix(a,b,1+x/h0),bc=mix(b,c,x/h1),cd=mix(c,d,(x-h1)/h2);
  return mix(mix(ab,bc,(x+h0)/(h0+h1)),mix(bc,cd,x/(h1+h2)),x/h1);
 }
 return {at,tangent:t=>at(t+.0001).subtract(at(t-.0001)).normalize()};
}

export function roundTube(curve,steps,radius,sides){
 const positions=[],normals=[],indices=[],lengths=[0];
 let previous=curve.at(0);
 for(let i=1;i<=200;i++){
  const point=curve.at(i/200);
  lengths.push(lengths.at(-1)+Vector3.Distance(previous,point));previous=point;
 }
 const axis=curve.tangent(0);
 const basis=[Vector3.Right(),Vector3.Up(),Vector3.Forward()].sort((a,b)=>Math.abs(axis.dot(a))-Math.abs(axis.dot(b)));
 let u=axis.cross(axis.cross(basis[0])).normalize(),prior=axis;
 for(let j=0;j<=steps;j++){
  const distance=j*lengths[200]/steps;
  let i=1;while(i<200&&lengths[i]<distance)i++;
  const t=(i-1+(distance-lengths[i-1])/(lengths[i]-lengths[i-1]))/200;
  const point=curve.at(t),direction=curve.tangent(t);
  u.applyRotationQuaternionInPlace(orient(prior,direction)).normalize();
  const v=direction.cross(u);prior=direction;
  for(let k=0;k<=sides;k++){
   const a=tau*k/sides,n=u.scale(-Math.cos(a)).add(v.scale(Math.sin(a)));
   positions.push(...point.add(n.scale(radius)).asArray());normals.push(...n.asArray());
   if(k&&j){const d=j*(sides+1)+k,a=d-sides-2;indices.push(a,d-1,a+1,d-1,d,a+1);}
  }
 }
 return hardwareMesh(positions,indices,normals);
}

export function roundedBlock(width,height,depth,segments,radius){
 const half=new Vector3(width,height,depth).scale(.5);
 const core=half.subtract(Vector3.One().scale(radius)),steps=2*segments+1;
 const points=[],normals=[];
 for(const axis of [0,1,2])for(const sign of [-1,1]){
  const point=(x,y)=>{
   const q=[0,0,0];q[axis]=sign;q[(axis+1)%3]=(2*x-steps)/steps;q[(axis+2)%3]=sign*(2*y-steps)/steps;
   const normal=Vector3.FromArray(q.map(v=>v-Math.sign(v)/steps)).normalize();
   const p=Vector3.FromArray(q.map(Math.sign)).multiply(core).add(normal.scale(radius));
   points.push(...p.asArray());normals.push(...normal.asArray());
  };
  for(let x=0;x<steps;x++)for(let y=0;y<steps;y++){
   point(x,y);point(x+1,y);point(x,y+1);point(x+1,y);point(x+1,y+1);point(x,y+1);
  }
 }
 return hardwareMesh(points,null,normals);
}

// Cut a flat outline, then roll both lips over two quarter-circle segments.
// The pad texture is planar in local XY before mounting on the pedal.
export function rolledPlate(path,depth,radius){
 const area=path.reduce((a,[x,y],i)=>{const [u,v]=path[(i+1)%path.length];return a+x*v-y*u;},0);
 const outline=area<0?[...path].reverse():path;
 const count=path.length,vertices=[];
 const outward=outline.map(([x,y],i)=>{
  const [u,v]=outline[(i+1)%count];
  return new Vector3(v-y,x-u,0).normalize();
 });
 function ring(z,offset){
  return outline.map(([x,y],i)=>{
   const a=outward[(i+count-1)%count],b=outward[i];
   const delta=a.add(b).scale(offset/(1+a.dot(b)));
   return [x+delta.x,y+delta.y,z];
  });
 }
 const layers=[ring(-radius,0),ring(-radius*Math.SQRT1_2,radius*Math.SQRT1_2),ring(0,radius),
  ring(depth,radius),ring(depth+radius*Math.SQRT1_2,radius*Math.SQRT1_2),ring(depth+radius,0)];
 const cap=earcut(outline.flat());
 for(let i=0;i<cap.length;i+=3){
  for(const j of [2,1,0])vertices.push(...layers[0][cap[i+j]]);
  for(const j of [0,1,2])vertices.push(...layers.at(-1)[cap[i+j]]);
 }
 for(let j=1;j<layers.length;j++)for(let i=0;i<count;i++){
  const k=(i+1)%count,a=layers[j-1],b=layers[j];
  vertices.push(...a[i],...a[k],...b[i],...b[i],...a[k],...b[k]);
 }
 const mesh=hardwareMesh(vertices);
 mesh.uvs=Float32Array.from(vertices.filter((_,i)=>i%3!==2),v=>v/.025);
 return mesh;
}
