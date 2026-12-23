import {BufferGeometry,BufferAttribute,Float32BufferAttribute} from 'three';
import {channelAt} from './m16-channel.js';

// Stable 8 m cells, independent of panel admission order. Use the surveyed
// profile to select steep wet reaches, not to claim surveyed boulder sites.
export function random(i,j,k){
 let h=Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791);
 h=Math.imul(h^(h>>>16),0x7feb352d);
 h=Math.imul(h^(h>>>15),0x846ca68b);
 return ((h^(h>>>16))>>>0)/4294967296;
}
export function rapidRocks(x0,z0){
 const rocks=[];
 // Halo includes wakes from the next panel. Only the owner draws the stone.
 for(let j=z0/8-2;j<z0/8+34;j++)for(let i=x0/8-2;i<x0/8+34;i++){
  const rand=k=>random(i,j,k);
  if(rand(1)>.58)continue;
  const x=i*8+1.7+4.6*rand(2),z=j*8+1.7+4.6*rand(3);
  const p=channelAt(x,z);
  if(!p||p.grade<.012||p.distance>58)continue;
  const radius=.76+1.12*rand(4)**2;
  if(p.bank<radius+.65||rand(5)>Math.min(1,(p.grade-.012)*50))continue;
  rocks.push({x,z,radius,height:radius*(.39+.47*rand(6)),level:p.level+.06,
   dx:p.dx,dz:p.dz,seed:rand(7),own:x>=x0&&x<x0+256&&z>=z0&&z<z0+256});
 }
 return rocks;
}

// Local coordinates in radii. Split the current across the shoulders,
// slow the sheltered centre, pile water upstream and trail two shear lines.
export function obstacleField(along,side,out){
 const width=Math.abs(side),d=along*along+side*side;
 const front=Math.max(0,1-Math.abs(along+1.12)*.87)*Math.max(0,1-width*.62);
 const flank=Math.max(0,1-Math.abs(width-1)*.83)*Math.max(0,1-Math.abs(along)*.48);
 const tail=Math.max(0,1-Math.abs(along-1.1)*.21)*Math.min(1,Math.max(0,along));
 const wake=tail*Math.max(0,1-Math.abs(width-(1+.13*along))*.98);
 out[0]=Math.sign(side)*flank*Math.max(-.38,Math.min(.9,.43-along*.59));
 out[1]=.85*Math.max(0,1-d*.82)+tail*Math.max(0,1-width*.87)*.74-.24*flank;
 out[2]=.31*front+.13*flank-.12*tail*Math.max(0,1-width);
 out[3]=Math.min(1,front+flank*.72+wake*.95);
}

export function boulders(rocks,origin){
 const pos=[],uv=[],idx=[];
 for(const {own,x,z,level,radius:r,height:h,seed} of rocks){
  if(!own)continue;
  const y=level-origin,start=pos.length/3;
  // Irregular tilted facets with submerged skirts and a small broken crown.
  for(let k=0;k<3;k++)for(let i=0;i<8;i++){
   const a=i*Math.PI/4+seed*6+k*.13;
   const u=Math.cos(a),v=Math.sin(a);
   const rad=r*[1.12,.95,.55][k]*(.84+.28*random(i,k,Math.floor(seed*65535)));
   const dy=k===0?-1.5:k===1?h*(.21+.18*v):h*(.84+.18*u-.14*v);
   pos.push(x+u*rad+(seed-.5)*k*r*.26,y+dy,z+v*rad*.85);
   uv.push(dy,seed);
   const a0=start+k*8+i,b=start+k*8+(i+1)%8;
   if(k<2)idx.push(a0,a0+8,b,b,a0+8,b+8);
   else idx.push(a0,start+24,b);
  }
  pos.push(x+(seed-.5)*r*.5,y+h,z);uv.push(h,seed);
 }
 if(!idx.length)return null;
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

// Refine only the existing wet triangles. Interpolating the original plane
// makes the fine and coarse surfaces coincide exactly when displacement fades.
export function rapidPanel(base,x0,z0,origin){
 const a=base.attributes,src=base.index.array,xyz=a.position.array;
 const stride=257,ids=new Uint32Array(stride*stride);
 const count=Math.min(ids.length,src.length*5);
 const pos=new Float32Array(count*3),uv=new Float32Array(count*2),flow=new Float32Array(count*2);
 const grade=new Float32Array(count),field=new Float32Array(count*4);
 const index=new (count>65535?Uint32Array:Uint16Array)(src.length*16);
 let n=0,m=0;
 const grid=new Uint32Array(25);
 for(let t=0;t<src.length;t+=3){
  const u=src[t],v=src[t+1],w=src[t+2];
  for(let j=0;j<=4;j++)for(let i=0;i<=4-j;i++){
   const c=j*.25,b=i*.25,d=1-b-c;
   const x=d*xyz[3*u+0]+b*xyz[3*v+0]+c*xyz[3*w+0];
   const z=d*xyz[3*u+2]+b*xyz[3*v+2]+c*xyz[3*w+2];
   const key=x-x0+stride*(z-z0);
   if(!ids[key]){
    ids[key]=n+1;
    pos[3*n]=x;pos[3*n+2]=z;
    pos[3*n+1]=d*xyz[3*u+1]+b*xyz[3*v+1]+c*xyz[3*w+1];
    grade[n]=d*a.riverSlope.array[u]+b*a.riverSlope.array[v]+c*a.riverSlope.array[w];
    for(let l=0;l<2;l++){
     uv[n*2+l]=d*a.uv.array[u*2+l]+b*a.uv.array[v*2+l]+c*a.uv.array[w*2+l];
     flow[n*2+l]=d*a.flowDirection.array[u*2+l]+b*a.flowDirection.array[v*2+l]+c*a.flowDirection.array[w*2+l];
    }
    n++;
   }
   grid[j*5+i]=ids[key]-1;
  }
  for(let j=0;j<4;j++)for(let i=0;i<4-j;i++){
   const k=j*5+i;
   index[m++]=grid[k];index[m++]=grid[k+1];index[m++]=grid[k+5];
   if(i+j<3){index[m++]=grid[k+1];index[m++]=grid[k+6];index[m++]=grid[k+5];}
  }
 }
 const rocks=rapidRocks(x0,z0),sample=new Float32Array(4);
 for(const {x,z,radius:r,dx,dz} of rocks){
  const reach=Math.ceil(6.5*r);
  for(let j=Math.max(0,Math.floor(z-z0)-reach);j<=Math.min(256,z-z0+reach);j++)
   for(let i=Math.max(0,Math.floor(x-x0)-reach);i<=Math.min(256,x-x0+reach);i++){
    const k=ids[j*stride+i]-1;
    if(k<0)continue;
    const ex=(x0+i-x)/r,ez=(z0+j-z)/r;
    obstacleField(ex*dx+ez*dz,ez*dx-ex*dz,sample);
    for(let l=0;l<4;l++)field[k*4+l]+=sample[l];
   }
 }
 const water=new BufferGeometry();
 for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['flowDirection',flow,2],['riverSlope',grade,1],['color',field,4]])
  water.setAttribute(name,new BufferAttribute(data.slice(0,n*size),size));
 water.setIndex(new BufferAttribute(index,1));
 water.computeBoundingSphere();water.boundingSphere.radius+=1;
 return {water,stones:boulders(rocks,origin)};
}
