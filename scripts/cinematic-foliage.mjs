// Offline only. Project the six tree and shrub species at four elevations.
// Each 6 × 4 block is one age and growth form, with two blocks per row.
import {random} from '../src/scenery/vegetation/habitat.js';

// Account for neighbouring shoots obscuring a pixel in a projected crown.
// Depth is in plant units. The blue channel also carries twig reflectance.
// Leave RG normals free to follow the actual solar direction at runtime.
export function shadeCrown(atlas,width,offset,size,depth){
  const taps=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const z=depth[y*size+x];
    if(z===-10)continue;
    let obscured=0;
    for(const [dx,dy] of taps){
      // Use the nearer horizon of two branch scales in each direction.
      let horizon=0;
      for(const radius of [2,7]){
        const i=x+dx*radius,j=y+dy*radius;
        if(i<0||i>=size||j<0||j>=size)continue;
        const dz=depth[j*size+i]-z;
        horizon=Math.max(horizon,dz/(.042*radius));
      }
      obscured+=Math.min(1,horizon);
    }
    const k=4*(offset+y*width+x);
    atlas[k+2]=Math.round(atlas[k+2]*(1-.54*obscured/taps.length));
  }
}

// Tileable, overlapping leaf whorls in RGB (two gradients, density).
// A stores a separate elongated, fissured bark pattern. Close meshes
// sample it along the stem using their own circumferential UVs.
export function bakeBranches(){
  const size=128;
  const field=new Float32Array(size*size);
  const index=(x,y)=>(x&127)+(y&127)*size;
  const packed=new Uint8ClampedArray(size*size*4);
  for(let i=0;i<420;i++){
    const x=random(i,0)*size,y=random(i,1)*size,angle=random(i,2)*Math.PI;
    const r=2+random(i,3)*5,h=.48+random(i,4)*.52;
    const ax=Math.cos(angle),ay=Math.sin(angle);
    for(let v=Math.ceil(y-r);v<=y+r;v++)for(let u=Math.ceil(x-r);u<=x+r;u++){
      const dx=(x-u)/r,dy=(y-v)/r;
      const along=dx*ax+dy*ay,across=dx*ay-dy*ax;
      const lobe=1-along*along-across*across*(1.2+.9*along);
      const k=index(u,v);
      field[k]=Math.max(field[k],h*lobe);
    }
  }
  // Periodic value noise with much longer correlation along the stem.
  function ridges(x,y,freq){
    const tx=x*freq/size,ty=y*freq/size/8;
    const i=Math.floor(tx),j=Math.floor(ty),fx=tx-i,fy=ty-j;
    const line=v=>(1-fx)*random(i%freq,v)+fx*random((i+1)%freq,v);
    return (1-fy)*line(j)+fy*line((j+1)%(freq/8));
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=index(x,y),offset=x+4*ridges(x,y,16);
    packed[4*i]=128+211*(field[index(x-1,y)]-field[index(x+1,y)]);
    packed[4*i+1]=128+211*(field[index(x,y-1)]-field[index(x,y+1)]);
    packed[4*i+2]=255*field[i];
    packed[4*i+3]=255*(.55*ridges(offset,y,32)+.35*ridges(offset,y,64)+.1*random(i,7));
  }
  return new Uint8Array(packed.buffer);
}
