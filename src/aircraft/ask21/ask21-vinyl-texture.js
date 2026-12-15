import * as THREE from 'three';

// Seamless, static 24mm embossed vinyl tile: normal XY, roughness, height.
// Created once and mipmapped; no per-frame generation or external asset.
export function createAsk21VinylTexture(){
 const size=256,cells=24,points=[];let seed=21051;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<cells;y++)for(let x=0;x<cells;x++)points.push([x+.2+random()*.6,y+.2+random()*.6]);
 const height=new Float32Array(size*size),data=new Uint8Array(size*size*4);
 const wrap=(v,n)=>(v%n+n)%n;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const px=x/size*cells,py=y/size*cells,cx=Math.floor(px),cy=Math.floor(py);let first=9,second=9;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const p=points[wrap(cy+j,cells)*cells+wrap(cx+i,cells)];
   const dx=px-(cx+i+p[0]%1),dy=py-(cy+j+p[1]%1),d=dx*dx+dy*dy;
   if(d<first){second=first;first=d;}else if(d<second)second=d;
  }
  const edge=Math.min(1,(Math.sqrt(second)-Math.sqrt(first))/.13);
  height[y*size+x]=edge*edge*(3-2*edge);
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const index=y*size+x,h=height[index];
  const dx=(height[y*size+wrap(x+1,size)]-height[y*size+wrap(x-1,size)])*.45;
  const dy=(height[wrap(y+1,size)*size+x]-height[wrap(y-1,size)*size+x])*.45;
  const length=Math.hypot(dx,dy,1);
  data[index*4]=Math.round((.5-dx/length*.5)*255);
  data[index*4+1]=Math.round((.5-dy/length*.5)*255);
  data[index*4+2]=Math.round((.74+h*.12)*255);data[index*4+3]=Math.round(h*255);
 }
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 texture.name='ASK21 static embossed vinyl · 24mm';
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}
