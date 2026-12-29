// Bake a local visibility volume from the ferry's metre-space glTF triangles.
// Usage: node scripts/bake-ferry-occlusion.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
const base=new URL('../public/models/watercraft/mf-vestrefjord',import.meta.url);
const glb=readFileSync(new URL(base+'.glb')),jsonLength=glb.readUInt32LE(12);
const asset=JSON.parse(glb.toString('utf8',20,20+jsonLength)),binary=28+jsonLength;
const cell=.6,origin=[-11,-5,-56],size=[38,46,188],count=size.reduce((a,b)=>a*b);
const solid=new Uint8Array(count),volume=new Uint8Array(count*4);
const index=(x,y,z)=>x+size[0]*(y+size[1]*z);
function attribute(id){
 const a=asset.accessors[id],v=asset.bufferViews[a.bufferView];
 const type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
 return new type(glb.buffer,glb.byteOffset+binary+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
}
const a=new Vector3(),b=new Vector3(),c=new Vector3(),p=new Vector3();
for(const mesh of asset.meshes)for(const primitive of mesh.primitives){
 const positions=attribute(primitive.attributes.POSITION),indices=attribute(primitive.indices);
 for(let i=0;i<indices.length;i+=3){
  a.fromArray(positions,3*indices[i]);b.fromArray(positions,3*indices[i+1]);c.fromArray(positions,3*indices[i+2]);
  const n=Math.max(1,Math.ceil(Math.max(Vector3.Distance(a,b),Vector3.Distance(a,c),Vector3.Distance(b,c))/(cell*.45)));
  b.subtractInPlace(a);c.subtractInPlace(a);
  for(let u=0;u<=n;u++)for(let v=0;v<=n-u;v++){
   p.copyFrom(a);b.scaleAndAddToRef(u/n,p);c.scaleAndAddToRef(v/n,p);
   solid[index(Math.floor((p.x-origin[0])/cell),Math.floor((p.y-origin[1])/cell),Math.floor((p.z-origin[2])/cell))]=1;
  }
 }
}
const rays=Array.from({length:48},(_,i)=>{
 const y=1-2*(i+.5)/48,r=Math.sqrt(1-y*y),phi=i*2.399963;
 return [Math.cos(phi)*r,y,Math.sin(phi)*r];
});
for(let z=0;z<size[2];z++)for(let y=0;y<size[1];y++)for(let x=0;x<size[0];x++){
 const offset=index(x,y,z)*4;
 let sum=0,dx=0,dy=0,dz=0;
 for(const [nx,ny,nz] of rays){
  let visibility=1;
  for(let step=1;step<=9;step++){
   const i=x+Math.round(nx*step),j=y+Math.round(ny*step),k=z+Math.round(nz*step);
   if(i<0||j<0||k<0||i>=size[0]||j>=size[1]||k>=size[2])break;
   if(solid[index(i,j,k)]){visibility=(step-1)/10;break;}
  }
  sum+=visibility;dx+=nx*visibility;dy+=ny*visibility;dz+=nz*visibility;
 }
 volume[offset]=Math.round(sum*255/48);
 for(const [i,d] of [dx,dy,dz].entries())volume[offset+i+1]=Math.round(127.5+d*255/48);
}
writeFileSync(new URL(base+'.ao.gz'),gzipSync(volume,{level:9}));
