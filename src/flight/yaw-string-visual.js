import * as T from 'three';

// Millimetre-scale yarn detail carried by the same centreline as the airflow
// animation. No screen-space fuzz or independent rigid tip that can detach.
export function createYawStringVisual({includeTape=true}={}){
 const group=new T.Group();group.name='WOOL_THREAD_3D';
 const rings=65,sides=10,positions=new Float32Array(rings*sides*3),normals=new Float32Array(positions.length),colors=new Float32Array(positions.length),indices=[];
 const geometry=new T.BufferGeometry();
 for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
  const shade=.84+.12*Math.sin(j/sides*Math.PI*2-i*.82)+.04*Math.sin(i*2.7+j*1.3),c=new T.Color(0xc94c3d).multiplyScalar(shade);c.toArray(colors,(i*sides+j)*3);
  if(i<rings-1){const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;indices.push(a,b,c,b,d,c);}
 }
 geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('normal',new T.BufferAttribute(normals,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('color',new T.BufferAttribute(colors,3));geometry.setIndex(indices);
 const yarnMaterial=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.96,metalness:0,sheen:.65,sheenColor:0xe58270,sheenRoughness:.9});
 const yarn=new T.Mesh(geometry,yarnMaterial);yarn.frustumCulled=false;group.add(yarn);
 // Sparse short flyaway fibres, with a few longer split ends. Stable seeds
 // prevent temporal sparkle; geometry deforms with the yarn every frame.
 const fibers=150,fiberPositions=new Float32Array(fibers*6),fiberGeometry=new T.BufferGeometry();fiberGeometry.setAttribute('position',new T.BufferAttribute(fiberPositions,3).setUsage(T.DynamicDrawUsage));
 const fuzzMaterial=new T.LineBasicMaterial({color:0xe88774,transparent:true,opacity:.24,depthWrite:false});const fuzz=new T.LineSegments(fiberGeometry,fuzzMaterial);fuzz.frustumCulled=false;group.add(fuzz);
 const tape=new T.Mesh(new T.BoxGeometry(.014,.00035,.019),new T.MeshPhysicalMaterial({color:0xe8ddbb,roughness:.64,transparent:true,opacity:.72,depthWrite:false}));tape.rotation.x=-Math.atan(.285);tape.position.set(0,.0008,0);if(includeTape)group.add(tape);
 const points=Array.from({length:rings},()=>new T.Vector3()),tangent=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),offset=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
 function frame(i){tangent.subVectors(points[Math.min(rings-1,i+1)],points[Math.max(0,i-1)]).normalize();u.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();v.crossVectors(tangent,u).normalize();}
 function radius(t){return .00088*(1-.42*t)*(1+.045*Math.sin(t*190));}
 return {group,update(sample){
  for(let i=0;i<rings;i++)sample(i/(rings-1),points[i]);
  for(let i=0;i<rings;i++){frame(i);const t=i/(rings-1);for(let j=0;j<sides;j++){const angle=j/sides*Math.PI*2,twist=1+.09*Math.sin(angle*3-t*180);offset.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));const k=(i*sides+j)*3;offset.toArray(normals,k);a.copy(points[i]).addScaledVector(offset,radius(t)*twist);a.toArray(positions,k);}}
  for(let f=0;f<fibers;f++){const fray=f>=fibers-10,t=fray?.94+(f-(fibers-10))*.005:((f*.61803398875)%1),i=Math.min(rings-2,Math.floor(t*(rings-1)));frame(i);const angle=f*2.39996323;offset.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));a.copy(points[i]).addScaledVector(offset,radius(t)*.8);b.copy(a).addScaledVector(offset,fray?.0009:.00022+(f%7)*.000055).addScaledVector(tangent,fray?.0025+(f%4)*.0005:.0006);a.toArray(fiberPositions,f*6);b.toArray(fiberPositions,f*6+3);}
  geometry.attributes.position.needsUpdate=true;geometry.attributes.normal.needsUpdate=true;fiberGeometry.attributes.position.needsUpdate=true;
 },dispose(){for(const object of [yarn,fuzz,tape]){object.geometry.dispose();object.material.dispose();}group.removeFromParent();}};
}
