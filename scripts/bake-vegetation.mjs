// Deterministic CPU projection of the same branching meshes used at LOD 0.
// Four elevations and two variants per species, or six with --cinematic.
// RG view normal, B occlusion, A coverage. Pass --check to verify in place.
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync,inflateSync} from 'node:zlib';
import {plantGeometry,sprayMask} from '../src/scenery/vegetation/species.js';
import {crownBase,crownTile,crownSize} from '../src/scenery/vegetation/crown-atlas.js';
import {bakeBranches,shadeCrown} from './cinematic-foliage.mjs';
const cinematic=process.argv.includes('--cinematic');
const mask=sprayMask(),N=crownTile,width=cinematic?2*crownSize:N*8;
const projected=cinematic?new Uint8Array(width*crownSize/4):null;
const atlas=new Uint8Array(width*(cinematic?crownSize:width)*4);
for(let kind=0;kind<(cinematic?6:8);kind++)for(let variant=0;variant<(cinematic?6:2);variant++)for(let view=0;view<(cinematic?2:1);view++){
  const g=plantGeometry(kind,0,variant,cinematic);
  const column=12*view+kind+(cinematic?(variant%2)*6:0);
  const block=cinematic?Math.floor(variant/2):variant;
  const {position:p,normal:n,uv,part}=g.attributes;
  for(let row=0;row<4;row++){
    const offset=(block*4+row)*N*width+column*N;
    const phi=Math.PI/6*row,a=Math.cos(phi),b=Math.sin(phi);
    const depth=new Float32Array(N*N).fill(-10);
    const x=new Float32Array(p.count),y=x.slice(),z=x.slice(),nx=x.slice(),ny=x.slice();
    for(let i=0;i<p.count;i++){
      const lateral=view?p.getZ(i):p.getX(i),depthAxis=view?-p.getX(i):p.getZ(i);
      x[i]=N*(.5+lateral*.82);
      nx[i]=view?n.getZ(i):n.getX(i);
      // Move lower boughs down on open-grown forms and up on older trees.
      // Preserve the foot, leader and projected height at all angles.
      const h=p.getY(i);
      const profile=cinematic?crownBase[variant]*Math.max(0,h*(1-h)):0;
      y[i]=N*(.5+(.82*(h-.5+profile)*a-.82*depthAxis*b)/(a+b));
      z[i]=depthAxis*a+(h-.5+profile)*b;
      ny[i]=n.getY(i)*a-(view?-n.getX(i):n.getZ(i))*b;
    }
    for(let t=0;t<g.index.count;t+=3){
      const i=g.index.getX(t),j=g.index.getX(t+1),k=g.index.getX(t+2);
      const det=(x[j]-x[i])*(y[k]-y[i])-(y[j]-y[i])*(x[k]-x[i]);
      if(Math.abs(det)<1e-7)continue;
      const x1=Math.min(N-2,Math.ceil(Math.max(x[i],x[j],x[k]))),y1=Math.min(N-2,Math.ceil(Math.max(y[i],y[j],y[k])));
      for(let r=Math.max(1,Math.floor(Math.min(y[i],y[j],y[k])));r<=y1;r++)
      for(let c=Math.max(1,Math.floor(Math.min(x[i],x[j],x[k])));c<=x1;c++){
        const u=((c+.5-x[i])*(y[k]-y[i])-(r+.5-y[i])*(x[k]-x[i]))/det;
        const v=((r+.5-y[i])*(x[j]-x[i])-(c+.5-x[i])*(y[j]-y[i]))/det;
        if(u<0||v<0||u+v>1)continue;
        const w=1-u-v,h=z[i]*w+z[j]*u+z[k]*v,idx=r*N+c;
        if(h<depth[idx])continue;
        const s=Math.floor(255*(uv.getX(i)*w+uv.getX(j)*u+uv.getX(k)*v));
        const d=Math.floor(255*(uv.getY(i)*w+uv.getY(j)*u+uv.getY(k)*v));
        const twig=part.getX(i)===1?mask[(d*256+s)*2+Number(kind>1)]:150;
        if(!twig)continue;
        const off=4*(offset+r*width+c);
        depth[idx]=h;
        atlas[off]=128+103*(nx[i]*w+nx[j]*u+nx[k]*v);
        atlas[off+1]=128+103*(ny[i]*w+ny[j]*u+ny[k]*v);
        atlas[off+2]=Math.min(255,(.48+.52*p.getY(i))*twig);
        atlas[off+3]=255;
      }
    }
    if(cinematic){
      shadeCrown(atlas,width,offset,N,depth);
      // Half-resolution signed depth in crown units. Ignore uncovered
      // samples when reducing the front surface. Empty texels stay neutral.
      const first=(block*4+row)*N*width/4+column*N/2;
      for(let r=0;r<N;r+=2)for(let c=0;c<N;c+=2){
        let sum=0,count=0;
        for(const delta of [0,1,N,N+1]){
          const h=depth[r*N+c+delta];
          if(h>-10){sum+=h;count++;}
        }
        projected[first+r*width/4+c/2]=Math.round(Math.max(0,Math.min(255,128+180*sum/(count||1))));
      }
    }
  }
}
const root=new URL('../public/vegetation/',import.meta.url);
function publish(name,data){
  const url=new URL(name+'.bin',root);
  if(process.argv.includes('--check')){
    if(!inflateSync(readFileSync(url)).equals(data))throw Error('Stale vegetation asset: '+name);
  }else writeFileSync(url,deflateSync(data,{level:9}));
}
publish(cinematic?'cinematic-crowns':'crowns',atlas);
if(cinematic){
  publish('cinematic-depth',projected);
  publish('cinematic-branches',bakeBranches());
}
else publish('sprays',mask);
