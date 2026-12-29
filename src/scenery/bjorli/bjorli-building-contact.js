import {m76,m77} from './field-features.js';
import * as THREE from 'three';
import {refreshGroundVertices} from './bjorli-ground-changes.js';
// One terrain-conforming batch for stable contact under both facilities.
// No shadow camera, additional light or per-frame rendering pass.
export function createBuildingContact(specs,sampleHeight){
 const size=64,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=Math.abs((x+.5)/size*2-1),v=Math.abs((y+.5)/size*2-1);
  const edge=m77?Math.hypot(Math.max(0,u-.78),Math.max(0,v-.78))+.78:Math.max(u,v);
  const fade=1-THREE.MathUtils.smoothstep(edge,.83,1),i=(y*size+x)*4;
  pixels.set([31,28,22,edge>.98?0:Math.round(fade*(m77?.80:m76?.69:.56)*255)],i);
 }
 const texture=new THREE.DataTexture(pixels,size,size);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
 const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5});
 const positions=[],uv=[],indices=[];
 for(const spec of specs){const w=spec.width??(spec.asset==='hangar'?30.7:27.4),d=spec.depth??(spec.asset==='hangar'?17.8:12.5),nx=Math.ceil(w/2),nz=Math.ceil(d/2),offset=positions.length/3,c=Math.cos(spec.angle),s=Math.sin(spec.angle);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const lx=(i/nx-.5)*w,lz=(j/nz-.5)*d,x=spec.x+c*lx+s*lz,z=spec.z-s*lx+c*lz;positions.push(x,sampleHeight(x,z)+.205,z);uv.push(i/nx,j/nz);}
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=offset+j*(nx+1)+i;indices.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2);}
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,material);mesh.name='Bjorli baked building ground contact';
 mesh.userData.refresh=()=>refreshGroundVertices(geometry,sampleHeight,.205,false);
 return mesh;
}
