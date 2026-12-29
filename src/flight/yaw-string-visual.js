import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {FlightPart} from '../aircraft/flight-part.js';
import {FlightGeometry,FlightStream,flightGeometryFromVertexData} from '../aircraft/flight-geometry.js';
import {FlightMaterial} from '../aircraft/gltf-materials.js';

// Millimetre-scale yarn detail carried by the same centreline as the airflow.
export function createYawStringVisual({includeTape=true,rings=65,sides=10,scene,sourceRoot,sourceStrand}={}){
 const group=scene?new FlightPart(scene,'WOOL_THREAD_3D'):sourceRoot.clone(false);
 group.name='WOOL_THREAD_3D';
 function append(name,geometry,material){
  const part=scene?new FlightPart(scene,name,geometry,material):sourceStrand.clone(false);
  if(scene)group.attach(part);
  else{
   part.name=name;part.geometry=geometry;part.material=material;
   part.position.set(0,0,0);part.scale.set(1,1,1);part.quaternion.set(0,0,0,1);
   group.add(part);
  }
  part.frustumCulled=false;
  return part;
 }
 const positions=new Float32Array(rings*sides*3),normals=new Float32Array(positions.length),colors=new Float32Array(positions.length),indices=[];
 const red=Color3.FromInts(201,76,61).toLinearSpace(true);
 for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
  const shade=.84+.12*Math.sin(j/sides*Math.PI*2-i*.82)+.04*Math.sin(i*2.7+j*1.3);
  red.scale(shade).toArray(colors,(i*sides+j)*3);
  if(i<rings-1){
   const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;
   indices.push(a,b,c,b,d,c);
  }
 }
 const geometry=new FlightGeometry({position:new FlightStream(positions,3),normal:new FlightStream(normals,3),
  color:new FlightStream(colors,3)},new FlightStream(Uint16Array.from(indices),1));
 append('Wool',geometry,new FlightMaterial({vertexColors:true,roughness:.96,sheen:.65,sheenColor:Color3.FromInts(229,130,112).toLinearSpace(true),sheenRoughness:.9}));
 // Stable short flyaway fibres with a few longer split ends.
 const fibers=150,fiberPositions=new Float32Array(fibers*6);
 const fiberGeometry=new FlightGeometry({position:new FlightStream(fiberPositions,3)});
 const fuzz=append('Fibres',fiberGeometry,new FlightMaterial({unlit:true,color:Color3.FromInts(232,135,116).toLinearSpace(true),transparent:true,opacity:.24,depthWrite:false}));
 fuzz.isMesh=false;fuzz.isLineSegments=fuzz.isLine=true;
 if(includeTape){
  const box=flightGeometryFromVertexData(CreateBoxVertexData({width:.014,height:.00035,depth:.019}));
  const tape=append('Tape',box,new FlightMaterial({color:Color3.FromInts(232,221,187).toLinearSpace(true),roughness:.64,transparent:true,opacity:.72,depthWrite:false}));
  Quaternion.RotationYawPitchRollToRef(0,-Math.atan(.285),0,tape.quaternion);
  tape.position.set(0,.0008,0);
 }
 const points=Array.from({length:rings},()=>new Vector3()),tangent=new Vector3(),u=new Vector3(),v=new Vector3(),offset=new Vector3(),a=new Vector3(),b=new Vector3();
 function frame(i){
  points[Math.min(rings-1,i+1)].subtractToRef(points[Math.max(0,i-1)],tangent).normalize();
  u.set(1,0,0);tangent.scaleAndAddToRef(-tangent.x,u);u.normalize();
  Vector3.CrossToRef(tangent,u,v);v.normalize();
 }
 function polar(angle){u.scaleToRef(Math.cos(angle),offset);v.scaleAndAddToRef(Math.sin(angle),offset);}
 function radius(t){return .00088*(1-.42*t)*(1+.045*Math.sin(t*190));}
 return {group,update(sample){
  for(let i=0;i<rings;i++)sample(i/(rings-1),points[i]);
  for(let i=0;i<rings;i++){
   frame(i);const t=i/(rings-1);
   for(let j=0;j<sides;j++){
    const angle=j/sides*Math.PI*2,twist=1+.09*Math.sin(angle*3-t*180),k=(i*sides+j)*3;
    polar(angle);offset.toArray(normals,k);
    a.copyFrom(points[i]);offset.scaleAndAddToRef(radius(t)*twist,a);a.toArray(positions,k);
   }
  }
  for(let f=0;f<fibers;f++){
   const fray=f>=fibers-10,t=fray?.94+(f-(fibers-10))*.005:((f*.61803398875)%1),i=Math.min(rings-2,Math.floor(t*(rings-1)));
   frame(i);polar(f*2.39996323);
   a.copyFrom(points[i]);offset.scaleAndAddToRef(radius(t)*.8,a);
   b.copyFrom(a);offset.scaleAndAddToRef(fray?.0009:.00022+(f%7)*.000055,b);
   tangent.scaleAndAddToRef(fray?.0025+(f%4)*.0005:.0006,b);
   a.toArray(fiberPositions,f*6);b.toArray(fiberPositions,f*6+3);
  }
  geometry.attributes.position.needsUpdate=true;geometry.attributes.normal.needsUpdate=true;fiberGeometry.attributes.position.needsUpdate=true;
 },dispose(){
  for(const object of group.children){object.geometry.dispose();object.material.dispose();}
  if(scene)group.dispose();else group.removeFromParent();
 }};
}
