// Deterministic CPU projection of the same branching meshes used at LOD 0.
// Four elevations, two azimuths per species. RG view normal, B occlusion,
// A coverage. No source photographs, renderer, GL context or network needed.
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {plantGeometry,sprayMask} from '../src/scenery/vegetation/species.js';
const mask=sprayMask(),N=96,width=N*8,height=N*8;
const atlas=new Uint8Array(width*height*4);
for(let kind=0;kind<8;kind++)for(let variant=0;variant<2;variant++){
  const g=plantGeometry(kind,0,variant);
  const {position:p,normal:n,uv,part}=g.attributes;
  for(let row=0;row<4;row++){
    const phi=Math.PI/6*row,a=Math.cos(phi),b=Math.sin(phi);
    const depth=new Float32Array(N*N).fill(-10);
    const x=new Float32Array(p.count),y=x.slice(),z=x.slice(),ny=x.slice();
    for(let i=0;i<p.count;i++){
      x[i]=N*(.5+p.getX(i)*.82);
      y[i]=N*(.5+(.82*(p.getY(i)-.5)*a-.82*p.getZ(i)*b)/(a+b));
      z[i]=p.getZ(i)*a+(p.getY(i)-.5)*b;
      ny[i]=n.getY(i)*a-n.getZ(i)*b;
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
        const off=4*((r+(variant*4+row)*N)*width+c+kind*N);
        depth[idx]=h;
        atlas[off]=128+103*(n.getX(i)*w+n.getX(j)*u+n.getX(k)*v);
        atlas[off+1]=128+103*(ny[i]*w+ny[j]*u+ny[k]*v);
        atlas[off+2]=Math.min(255,(.48+.52*p.getY(i))*twig);
        atlas[off+3]=255;
      }
    }
  }
}
const root=new URL('../public/vegetation/',import.meta.url);
writeFileSync(new URL('crowns.bin',root),deflateSync(atlas,{level:9}));
writeFileSync(new URL('sprays.bin',root),deflateSync(mask,{level:9}));
