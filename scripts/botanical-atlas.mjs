// Offline only. Project the same woody limbs and cutout sprays as LOD 0.
// Reuse the legacy shrub and ground-cover slots byte for byte.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {deflateSync,inflateSync} from 'node:zlib';
import {crownBase,crownTile as N,crownSize} from '../src/scenery/vegetation/crown-atlas.js';
import {shadeCrown} from './cinematic-foliage.mjs';

const root=new URL('../public/vegetation/',import.meta.url);
const read=name=>inflateSync(readFileSync(new URL(name+'.bin',root)));
const forms=[0,0,1,1,2,3];
const byte=x=>Math.min(255,Math.max(0,Math.round(x)));
const samplesPerAxis=3,edge=N*samplesPerAxis;

function coverage(){
 const path=fileURLToPath(new URL('../textures/m79/fir-relief.jpg',root));
 const needles=execFileSync('ffmpeg',['-v','error','-i',path,'-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:14e6});
 const leaves=read('enlb-leaves');
 assert.equal(needles.length,2048*2048*3);
 assert.equal(leaves.length,256*256*4);
 // Match the material tag baked into each trimmed LOD 0 card.
 // Alpha lives in R on fir and G on leaves.
 return (kind,part,u,v)=>{
  if(part<.5)return 150;
  if(kind>=2){
   const leaf=leaves[4*(byte(255*v)*256+byte(255*u))+1];
   return leaf>72?leaf:0;
  }
  const mirror=part>1.02;
  const x=mirror?.82-.32*(u-.5):.81+.36*(u-.5);
  const y=mirror?.798-.346*v:.395-.39*v;
  const mask=needles[3*(Math.floor(y*2048)*2048+Math.floor(x*2048))];
  return mask>60?Math.min(219,mask):0;
 };
}

function project(tree,kind,side,row,warp,opacity){
 const {position:p,normal:n,uv,part,index}=tree;
 const a=Math.cos(row*Math.PI/6),b=Math.sin(row*Math.PI/6);
 const x=new Float32Array(part.length),y=x.slice(),z=x.slice(),nx=x.slice(),ny=x.slice();
 // A pair of cinematic forms shares one skeleton. The vertical warp
 // vanishes overhead, so also sample a different azimuth of that model.
 const angle=(side?Math.PI/2:0)+warp*.48;
 const c=Math.cos(angle),s=Math.sin(angle);
 for(let i=0;i<part.length;i++){
  const j=3*i,h=p[j+1],vertical=h-.5+warp*Math.max(0,h*(1-h));
  const along=c*p[j+2]-s*p[j];
  x[i]=edge*(.5+.82*(c*p[j]+s*p[j+2]));
  y[i]=edge*(.5+.82*(vertical*a-along*b)/(a+b));
  z[i]=along*a+vertical*b;
  nx[i]=c*n[j]+s*n[j+2];
  ny[i]=n[j+1]*a-(c*n[j+2]-s*n[j])*b;
 }
 const depth=new Float32Array(edge*edge).fill(-10),rgb=new Uint8Array(edge*edge*3);
 const wood=new Uint8Array(edge*edge);
 for(let t=0;t<index.length;t+=3){
  const i=index[t],j=index[t+1],k=index[t+2];
  const dx=x[j]-x[i],dy=y[j]-y[i],ex=x[k]-x[i],ey=y[k]-y[i];
  const det=dx*ey-dy*ex;
  if(Math.abs(det)<1e-7)continue;
  const left=Math.max(samplesPerAxis,Math.floor(Math.min(x[i],x[j],x[k])));
  const right=Math.min(edge-samplesPerAxis-1,Math.ceil(Math.max(x[i],x[j],x[k])));
  const top=Math.max(samplesPerAxis,Math.floor(Math.min(y[i],y[j],y[k])));
  const bottom=Math.min(edge-samplesPerAxis-1,Math.ceil(Math.max(y[i],y[j],y[k])));
  for(let r=top;r<=bottom;r++)for(let c=left;c<=right;c++){
   const u=((c+.5-x[i])*ey-(r+.5-y[i])*ex)/det;
   const v=((r+.5-y[i])*dx-(c+.5-x[i])*dy)/det;
   if(u<0||v<0||u+v>1)continue;
   const w=1-u-v,d=z[i]*w+z[j]*u+z[k]*v,l=r*edge+c;
   if(d<depth[l])continue;
   const s=uv[2*i]*w+uv[2*j]*u+uv[2*k]*v;
   const q=uv[2*i+1]*w+uv[2*j+1]*u+uv[2*k+1]*v;
   const colour=opacity(kind,part[i],s,q);
   if(!colour)continue;
   depth[l]=d;
   wood[l]=part[i]<.5?1:0;
   rgb[3*l]=byte(128+103*(nx[i]*w+nx[j]*u+nx[k]*v));
   rgb[3*l+1]=byte(128+103*(ny[i]*w+ny[j]*u+ny[k]*v));
   const h=p[3*i+1]*w+p[3*j+1]*u+p[3*k+1]*v;
   rgb[3*l+2]=byte((.48+.52*h)*colour);
  }
 }
 return {depth,rgb,wood};
}

function resolve({depth,rgb,wood},atlas,width,offset,projected,kind){
 const front=new Float32Array(N*N).fill(-10);
 const samples=Array.from({length:samplesPerAxis**2},(_,i)=>Math.floor(i/samplesPerAxis)*edge+i%samplesPerAxis);
 let occupied=0;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const l=y*N+x,dst=4*(offset+y*width+x);
  let hits=0,r=0,g=0,b=0,z=0,stem=0;
  for(const delta of samples){
   const src=samplesPerAxis*(y*edge+x)+delta;
   if(depth[src]===-10)continue;
   hits++;z+=depth[src];stem+=wood[src];
   r+=rgb[3*src];g+=rgb[3*src+1];b+=rgb[3*src+2];
  }
  // The previous any-hit rule dilated overlapping leaf sprays into an
  // unbroken canopy. Require a third of the 3x3 footprint for broadleaf.
  // Preserve single-sample limbs, leaders and binary premultiplied normals.
  if(hits<(kind>=2&&!stem?3:1)){atlas.fill(0,dst,dst+4);continue;}
  front[l]=z/hits;
  atlas[dst]=byte(r/hits);atlas[dst+1]=byte(g/hits);
  atlas[dst+2]=byte(b/hits);atlas[dst+3]=255;
  occupied++;
 }
 assert.ok(occupied>0,'Empty botanical crown projection');
 shadeCrown(atlas,width,offset,N,front);
 if(!projected)return;
 const first=Math.floor(offset/width)*width/4+offset%width/2;
 for(let y=0;y<N;y+=2)for(let x=0;x<N;x+=2){
  let sum=0,count=0;
  for(const delta of [0,1,N,N+1]){
   const d=front[y*N+x+delta];
   if(d!==-10){sum+=d;count++;}
  }
  projected[first+y*width/4+x/2]=byte(128+180*sum/(count||1));
 }
}

export function bakeAtlas(getTree,{check=process.argv.includes('--check'),publish=true}={}){
 const opacity=coverage();
 const standard=read('crowns');
 const maps={
  crowns:Buffer.concat([standard,standard]),
  'cinematic-crowns':read('cinematic-crowns'),
  'cinematic-depth':read('cinematic-depth')
 };
 for(const cinematic of [false,true]){
  const atlas=cinematic?maps['cinematic-crowns']:maps.crowns;
  const width=cinematic?2*crownSize:8*N;
  const projected=cinematic?maps['cinematic-depth']:null;
  assert.equal(atlas.length,4*width*(cinematic?crownSize:16*N));
  for(let kind=0;kind<5;kind++)for(let form=0;form<(cinematic?6:4);form++){
   const variant=cinematic?forms[form]:form;
   const tree=getTree(kind,variant);
   const block=cinematic?Math.floor(form/2):form;
   for(let side=0;side<(cinematic?2:1);side++)for(let row=0;row<4;row++){
    const column=kind+(cinematic?12*side+(form%2)*6:0);
    const offset=N*((4*block+row)*width+column);
    const pixels=project(tree,kind,side,row,cinematic?crownBase[form]:0,opacity);
    resolve(pixels,atlas,width,offset,projected,kind);
   }
  }
 }
 for(const [name,data] of Object.entries(maps)){
  const file='botanical-'+name;
  if(check)assert.ok(read(file).equals(data),'Stale '+file);
  else if(publish)writeFileSync(new URL(file+'.bin',root),deflateSync(data,{level:9}));
 }
 return maps;
}
