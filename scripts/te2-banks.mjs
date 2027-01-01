// Offline, ENLB east/south metres. The M1 grid is north-first, with
// decimetre DTM1 heights. Only the visual offset field is modified.
import {channelAt,carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {clamp,lerp,smoothstep} from '../src/scenery/terrain/terrain-math.js';

// Use Cartesian coordinates for bank variation. ELVIS station can jump
// from the outgoing to the returning arm of a bend on the same sandbar.
import {noise} from './te2-landforms.mjs';

// Reproduce the near grid before render-only relief. The 120° airport
// grade and the 4 cm mesh bias precede carveRiver in terrain-grid-kernel.
function graded(x,z,msl){
 const c=-.5,s=Math.sqrt(.75);
 const flatten=clamp((90-Math.abs(x*c+z*s))/35,0,1)*clamp((515-Math.abs(x*s-z*c))/55,0,1);
 return bjorliApronTerrainHeight(x,z,(msl-583)*(1-flatten)+.04);
}

// Distance to mapped infrastructure in cell centres. A full cell on each
// side of the access mask stays fixed even after bilinear resampling.
function accessWeight(masks,i){
 let nearest2=16;
 const col=i%1000;
 for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
  if(col+k<0||col+k>=1000)continue;
  if(masks[4*(i+1000*j+k)+3])nearest2=Math.min(nearest2,j*j+k*k);
 }
 return smoothstep(nearest2,2,16);
}

// A low shingle tread interrupts the previous single smooth ramp. High
// surveyed banks get shorter, steeper cuts. The position of each break
// wanders over tens of metres, with smaller fingers of coarse deposit.
// These are plausible cross-sections, not measured erosion depths.
function crossSection(x,z,d,head,relief,k){
 const reach=noise(x/31,z/31);
 const lobe=noise((x+3*reach)/10,(z-4*reach)/10);
 const facet=noise((x+.6*z)/4,(z-.6*x)/4);
 const high=smoothstep(head,1.3,4.9);
 const cut=5.8-1.65*high+1.85*reach+1.1*lobe+.55*facet;
 const width=2.55+.55*high+.52*lobe;
 const apron=smoothstep(d,0,2.15+.55*lobe);
 const wall=smoothstep(d,cut-width,cut+width);
 const toe=lerp(-.32,.13+.15*d,apron);
 const shingle=.34*lobe+.19*facet+.12*reach;
 const ledge=lerp(toe,Math.max(.25,head),wall);
 const prominence=(relief[k+2]-128)/127;
 // Narrow channels drain the back of the terrace. Split the bank into
 // projecting shoulders and recesses without moving the water polygon.
 const crease=noise((x+.28*d)/13,(z-.55*d)/13)+.23*prominence;
 const gully=(1-smoothstep(Math.abs(crease),.02,.23))*(.52+.32*high);
 const spur=.33*smoothstep(facet+.41*lobe,.09,.75)+.18*prominence;
 const broken=apron*(shingle+(spur-gully)*smoothstep(d,1.4,4.2));
 return Math.max(lerp(-.32,.06,apron),ledge+broken);
}

export function shapeBanks({height,relief,masks},delta){
 if(height.length!==1e6||relief.length!==4e6||masks.length!==4e6||delta.length!==1e6)
  throw Error('Expected aligned ENLB metre grids');
 for(let i=0;i<1e6;i++){
  const x=i%1000-499.5,z=Math.floor(i/1000)-499.5;
  const p=channelAt(x,z);
  if(!p||p.bank<=-14)continue;
  const k=4*i;
  if(height[i]===65535||!relief[k+3]||masks[k+3]){
   delta[i]=0;
   continue;
  }
  const ground=graded(x,z,height[i]*.1);
  const base=carveRiver(x,z,ground,583)+583-p.level;
  if(p.bank>=0){
   // Leave existing deep water alone. The M1 fit limits the depth of
   // cuts at isolated high points. Keep those below the surface too.
   delta[i]=clamp(-.32-base,-2.39,0);
   continue;
  }
  const d=-p.bank;
  const target=crossSection(x,z,d,ground+583-p.level,relief,k);
  const weight=(1-smoothstep(d,7.5,14))*(1-smoothstep(p.distance,80,96));
  const offset=lerp(delta[i],clamp(target-base,-2.39,2.39),weight);
  delta[i]=lerp(delta[i],offset,accessWeight(masks,i));
 }
 return delta;
}
