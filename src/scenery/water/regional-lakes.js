import * as THREE from 'three';
import {createWaterBoundaryIndex} from './water-boundary-index.js';

// A coarse spatial index selects exact vector tests; detail is never simplified.
export function indexRegionalLakes(lakes){
 const cells=new Map(),size=2000;
 const entries=lakes.map(lake=>{
  const points=lake.polygons.flatMap(p=>p.outer),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
  const entry={...lake,bounds,contains:createWaterBoundaryIndex(lake.polygons)};
  for(let x=Math.floor(bounds.minX/size);x<=Math.floor(bounds.maxX/size);x++)for(let z=Math.floor(bounds.minZ/size);z<=Math.floor(bounds.maxZ/size);z++){
   const key=`${x}:${z}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(entry);
  }
  return entry;
 });
 return {entries,at(x,z){return (cells.get(`${Math.floor(x/size)}:${Math.floor(z/size)}`)||[]).find(e=>e.contains(x,z))||null;}};
}

export function createRegionalLakes({scene,index,originElevation,sourceMaterial,renderBatches}){
 const root=new THREE.Group();root.name='Bjorli regional lakes';scene.add(root);
 const time={value:0};
 // Surrounding lakes use the scene's weather/time-matched sky environment.
 // No incorrect copy of the main lake's planar reflection at another elevation.
 // Advanced main-water modes use a white base and supply absorption in GLSL.
 // Do not copy that white base onto an ordinary physical material.
 const material=new THREE.MeshPhysicalMaterial({color:0x17292e,roughness:.22,metalness:0,ior:1.333,specularIntensity:1,envMapIntensity:sourceMaterial.envMapIntensity,depthWrite:true});
 material.onBeforeCompile=shader=>{
  shader.uniforms.lakeTime=time;
  shader.vertexShader='varying vec3 lakeWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlakeWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='uniform float lakeTime;varying vec3 lakeWorld;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec2 slope=vec2(0.);
   for(int i=0;i<6;i++){
    float fi=float(i),angle=.41+fi*2.399963;
    vec2 dir=vec2(cos(angle),sin(angle));float k=.6+fi*.87;
    float phase=dot(lakeWorld.xz,dir)*k-lakeTime*sqrt(9.81*k)+fi*17.3;
    float width=length(vec2(dFdx(phase),dFdy(phase)));
    slope+=dir*cos(phase)*(.035/(1.+fi*.25))*exp(-width*width);
   }
   normal=normalize(mat3(viewMatrix)*normalize(vec3(-slope.x,1.,-slope.y)));
  `);
 };
 const entries=index.entries.map(lake=>({lake,mesh:null}));let disposed=false,nextVisibility=0;
 const batched=[];
 for(const batch of renderBatches||[]){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));
  const normals=new Float32Array(batch.positions.length);for(let i=1;i<normals.length;i+=3)normals[i]=1;
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.setIndex(batch.indices);geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,material);mesh.position.y=.04-originElevation;root.add(mesh);batched.push(mesh);
 }
 return {update(viewer,seconds){
  if(disposed)return;time.value=seconds;
  if(!sourceMaterial.userData.waterTuningEnabled)material.color.copy(sourceMaterial.color);
  else material.color.set(0x17292e);
  material.envMapIntensity=sourceMaterial.envMapIntensity;
  if(renderBatches){
   if(seconds>=nextVisibility){nextVisibility=seconds+.25;for(const mesh of batched){const s=mesh.geometry.boundingSphere;mesh.visible=Math.hypot(viewer.x-s.center.x,viewer.z-s.center.z)<35000+s.radius;}}
   return;
  }
  let built=false;
  for(const entry of entries){const b=entry.lake.bounds,dx=Math.max(b.minX-viewer.x,0,viewer.x-b.maxX),dz=Math.max(b.minZ-viewer.z,0,viewer.z-b.maxZ),near=Math.hypot(dx,dz)<35000;
   if(!entry.mesh&&near&&!built){
    const shapes=entry.lake.polygons.map(p=>{const shape=new THREE.Shape(p.outer.map(([x,z])=>new THREE.Vector2(x,-z)));shape.holes=p.holes.map(r=>new THREE.Path(r.map(([x,z])=>new THREE.Vector2(x,-z))));return shape;});
    entry.mesh=new THREE.Mesh(new THREE.ShapeGeometry(shapes),material);entry.mesh.rotation.x=-Math.PI/2;entry.mesh.position.y=entry.lake.elevation-originElevation+.04;entry.mesh.name=entry.lake.name;root.add(entry.mesh);built=true;
   }
   if(entry.mesh)entry.mesh.visible=near;
  }
 },dispose(){disposed=true;root.removeFromParent();for(const e of entries)e.mesh?.geometry.dispose();for(const mesh of batched)mesh.geometry.dispose();material.dispose();}};
}
