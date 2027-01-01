import {smoothstep} from '../terrain/terrain-math.js';

// 4 × 4 quarter-kilometre pages. Each page owns a one-sample gutter so
// that a bilinear footprint never reads a different atlas rectangle.
export const pageSide=250,pitch=pageSide+2,pageCells=pitch*pitch,fieldCells=16*pageCells;
export function overlapsSurvey(b){
 return b.minX<500&&b.maxX>-500&&b.minZ<500&&b.maxZ>-500;
}

export function displacementAt(field,x,z){
 if(Math.max(Math.abs(x),Math.abs(z))>=500)return 0;
 const col=Math.floor((x+500)/pageSide),row=Math.floor((z+500)/pageSide);
 const u=x+500.5-col*pageSide,v=z+500.5-row*pageSide;
 const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 const k=(row*4+col)*pageCells+j*pitch+i;
 return .01*((field[k]*(1-a)+field[k+1]*a)*(1-b)+(field[k+pitch]*(1-a)+field[k+pitch+1]*a)*b);
}

export function reliefInfluence(x,z,b){
 const edge=500-Math.max(Math.abs(x),Math.abs(z));
 if(edge<=0)return 0;
 const ring=Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);
 return smoothstep(edge,0,35)*smoothstep(ring,12,45);
}

// Use the completed contact surface before the original photo-driven relief.
// Blue aerial texels and baked shadows must not punch holes in the bank.
export function displaceSurface(field,positions,contact,bounds){
 let count=0,maxCm=0;
 for(let j=0,k=0;j<contact.length;j++,k+=3){
  const x=positions[k],z=positions[k+2],w=reliefInfluence(x,z,bounds);
  if(!w)continue;
  const d=displacementAt(field,x,z);
  positions[k+1]+=w*(contact[j]+d-positions[k+1]);
  if(Math.abs(d)>.005)count++;
  maxCm=Math.max(maxCm,Math.abs(d*w));
 }
 return {count,maxCm:Math.round(maxCm*100)};
}
