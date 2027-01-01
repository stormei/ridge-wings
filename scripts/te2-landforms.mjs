// Offline ENLB visual residual in metres. Use the original M1 survey
// channels before runway protection. This field is never a contact DEM.
import {BJORLI_RUNWAY as strip} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {AIRFIELD_FRAME as club,bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';
import {clamp,lerp,smoothstep} from '../src/scenery/terrain/terrain-math.js';

const n=1000,angle=strip.headingDeg*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
const sa=Math.sin(club.angle),ca=Math.cos(club.angle);

// Separable Euclidean clearance. The first pass measures horizontal
// distance to the nearest veto, clipped to the support of the shoulder.
// Include partial coverage so a narrow driveway survives interpolation.
function clearanceRows(height,relief,masks){
 const distance=new Uint8Array(n*n);
 for(let j=0;j<n*n;j+=n){
  let d=7;
  for(let i=j;i<j+n;i++){
   const k=4*i;
   if(height[i]===65535||!relief[k+3]||masks[k+2]||masks[k+3])d=0;
   distance[i]=d;
   if(d<7)d++;
  }
  for(let i=j+n-2;i>=j;i--)distance[i]=Math.min(distance[i],distance[i+1]+1);
 }
 return distance;
}

function clearance(rows,i){
 let best=rows[i]**2;
 for(let d=1;d*d<best;d++){
  if(i>=d*n)best=Math.min(best,d*d+rows[i-d*n]**2);
  if(i+d*n<rows.length)best=Math.min(best,d*d+rows[i+d*n]**2);
 }
 return smoothstep(Math.sqrt(best),2,7);
}

// Filter the amplitude of the inferred detail across field boundaries.
// Taper unknown land towards a modest residual. No hard biome steps.
function roughnessRows(masks){
 const rows=new Float32Array(n*n);
 for(let j=0;j<rows.length;j+=n){
  for(let x=0;x<n;x++){
   let sum=0;
   for(let d=-4;d<=4;d++){
    const k=4*(j+clamp(x+d,0,n-1));
    sum+=(5-Math.abs(d))*(.52*masks[k]-.27*masks[k+1]);
   }
   rows[j+x]=.48+sum/(25*255);
  }
 }
 return rows;
}

function hash(x,z){
 let v=Math.imul(x,1597334677)^Math.imul(z,3812015801);
 v=Math.imul(v^(v>>>16),2246822519);
 return (v^(v>>>13))/2147483648;
}
export function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z);
 const u=smoothstep(x-i,0,1),v=smoothstep(z-j,0,1);
 return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v);
}

// The mown landing field beside the hangar occupies approximately
// 350 × 50 m. Protect the entire rectangle in the existing club frame.
function airfieldWeight(x,z,along,across){
 const apron=bjorliApronTerrainHeight(x,z,1);
 const u=ca*(x-club.x)-sa*(z-club.z),v=sa*(x-club.x)+ca*(z-club.z);
 const gap=Math.max(-u,u-350,Math.abs(v-42)-25);
 const runway=Math.max(Math.abs(across)-strip.widthM/2,Math.abs(along)-strip.lengthM/2);
 return apron*smoothstep(gap,2,12)*smoothstep(runway,3,10);
}

// World-locked drainage follows the M79 grass banks. Broaden the dry
// shoulder towards the trees and let individual patches of the berm
// subside. The interrupted south section leaves the club crossing clear.
function verge(along,across,broad,fine){
 const side=Math.sign(across);
 const end=Math.min(408-Math.abs(along),side<0?Math.max(252-along,along-402):408);
 const offset=Math.abs(across)-swaleCentre(along,side);
 const width=3.9+.65*broad;
 const channel=1-smoothstep(Math.abs(offset),.48,width);
 const lip=1-smoothstep(Math.abs(offset-width-1.6*broad),.2,4.6);
 const inner=1-smoothstep(Math.abs(offset+width+.6),0,3.8);
 return .078*broad+.055*fine+smoothstep(end,0,21)*
  ((.29+.18*broad+.11*fine)*lip+.115*inner-(.61+.105*broad+.075*fine)*channel);
}

export function buildLandforms({height,relief,masks}){
 if(height?.length!==n*n||relief?.length!==4*n*n||masks?.length!==4*n*n)
  throw Error('Expected 1000 × 1000 ENLB height, relief and mask fields');
 const delta=new Float32Array(n*n);
 const distances=clearanceRows(height,relief,masks),rough=roughnessRows(masks);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const index=j*n+i,k=4*index;
  const clear=clearance(distances,index);
  if(!clear)continue;
  const x=i-499.5,z=j-499.5;
  const dx=x-strip.centerX,dz=z-strip.centerZ;
  const along=dx*s-dz*c,across=-dx*c-dz*s;
  const weight=clear*airfieldWeight(x,z,along,across);
  if(!weight)continue;
  let cover=0;
  for(let d=-4;d<=4;d++)cover+=(5-Math.abs(d))*rough[clamp(j+d,0,n-1)*n+i]/25;

  // Synthetic alluvial folds run roughly along the valley. Reinforce
  // mapped concavities, attenuate on steep ground and leave the actual
  // waterline to the channel profile. No survey of ditch depths exists.
  const grade=Math.hypot(relief[k]-128,relief[k+1]-128)/127;
  const prominence=(relief[k+2]-128)/127;
  const broad=noise(along/39,across/19);
  const warp=noise(x/17,z/16);
  const fine=noise((.94*x-.34*z)/4.3,(.94*z+.34*x)/3.6);
  const valley=noise((along+5*broad)/26,(across+4*warp)/11);
  const hollow=Math.abs(valley+.2*broad+.36*prominence);
  const rill=1-smoothstep(hollow,.025,.22);
  const ridge=1-smoothstep(Math.abs(hollow-.35),0,.24);
  const hummock=noise((along+warp)/8.4,(across+2*broad)/4.9);
  const terrain=.42*broad+.28*valley+.3*prominence+
   .29*hummock+.21*fine+.19*ridge-(.44-.22*prominence)*rill;
  const wild=cover*terrain*(1-.75*smoothstep(grade,.32,.86));
  const turf=1-smoothstep(Math.max(Math.abs(across)-42,Math.abs(along)-422),0,16);
  const residual=turf?lerp(wild,verge(along,across,broad,fine),turf):wild;
  delta[index]=weight*clamp(residual,-.9,.9);
 }
 return delta;
}
