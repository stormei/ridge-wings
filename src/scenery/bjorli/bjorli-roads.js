import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import * as THREE from 'three';
function map(name,w,h,paint){
 const bytes=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=4*(y*w+x),pixel=paint(x,y);
  if(typeof pixel==='number')bytes[k]=bytes[k+1]=bytes[k+2]=Math.round(255*pixel);
  else bytes.set(pixel,k);
  bytes[k+3]=255;
 }
 const texture=new THREE.DataTexture(bytes,w,h);
 texture.name='Bjorli '+name;
 texture.magFilter=THREE.LinearFilter;
 texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;
 texture.anisotropy=4;
 texture.needsUpdate=true;
 return texture;
}

export function roadCrossSection(){
 return map('road cross section',64,256,(x,y)=>{
  const t=Math.abs(y-127.5)/128;
  if(x<20){
   if(t<.013)return [240,162,32];
   if(Math.abs(t-.727)<.013)return [243,237,218];
   if(t>.78)return [76,67,51];
  }
  if(x>=44)return Math.abs(t-.47)<.19?[177,149,106]:[110,102,82];
  const wear=Math.cos(t*Math.PI*5);
  return [.187*255+5*wear,49+5*wear,51+5*wear];
 });
}

// Around ENLB the 1 m ground grid resolves the road crown, small drains and
// embankments. Spanning the shoulders with one quad can bury an entire lane.
// Keep the original endpoints and sample interior columns in the same strip.
export function createVillageRoads(routes,sampleHeight){
 const positions=[],uvs=[],colors=[],indices=[];
 for(const [x,z,x1,z1,width,track] of routes){
  const dx=x1-x,dz=z1-z,length=Math.hypot(dx,dz);
  if(length<.01||width<=0)continue;
  const local=Math.abs(x+x1)<2000+Math.abs(dx)&&Math.abs(z+z1)<2000+Math.abs(dz);
  const steps=Math.ceil(length/(local?2:20));
  const lanes=local?Math.ceil(width/2):1;
  const selector=track?.83:width===11?.16:.5;
  const nx=-dz/length*width,nz=dx/length*width;
  for(let i=0;i<=steps;i++){
   const t=i/steps;
   for(let j=0;j<=lanes;j++){
    const v=j/lanes,px=x+dx*t+nx*(v-.5),pz=z+dz*t+nz*(v-.5);
    const a=positions.length/3,b=a+lanes+1;
    const margin=Math.max(0,Math.min(1,(1000-Math.max(Math.abs(px),Math.abs(pz)))/120));
    positions.push(px,sampleHeight(px,pz)+.12+.05*margin,pz);
    uvs.push(selector,v);
    colors.push(.82,.82,.82);
    if(i<steps&&j<lanes)indices.push(a,a+1,b,a+1,b+1,b);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 return geometry;
}

// Local crossfalls can move when the photo grids replace coarse terrain.
// Reuse the contact-based road height as a lower bound on each revision.
// Only sample the near rings. Coarse regional triangles would pull roads
// up the side of the valley and detach them from their buildings.
export function roadConformance(geometry,rings){
 const p=geometry.attributes.position,indices=[],initial=[];
 for(let i=0;i<p.count;i++){
  if(Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i)))>1600)continue;
  indices.push(i);
  initial.push(p.getY(i));
 }
 p.setUsage(THREE.DynamicDrawUsage);
 let last;
 return revision=>{
  if(revision===last)return false;
  last=revision;
  const active=rings.filter(r=>r.zoom>=16&&r.mesh?.visible);
  let changed=false;
  for(let k=0;k<indices.length;k++){
   const i=indices[k],x=p.getX(i),z=p.getZ(i);
   let y=initial[k];
   for(const ring of active){
    const h=sampleLodSurfaceHeight(ring,x,z);
    if(!Number.isFinite(h))continue;
    y=Math.max(y,Math.min(y+.7,h+.18));
    break;
   }
   y=Math.fround(y);
   if(p.getY(i)!==y){p.setY(i,y);changed=true;}
  }
  if(changed){
   p.needsUpdate=true;
   geometry.computeBoundingSphere();
  }
  return changed;
 };
}
