import {m76} from './field-features.js';
import {GroundMap} from '../airfield/ground.js';
import {BJORLI_VEGETATION_EXCLUSIONS as data} from './bjorli-vegetation-exclusions.js';
import {BJORLI_RUNWAY as runway} from './bjorli-airfield-layout.js';
export const BJORLI_GROUND_MASK={size:m76?2048:1024,min:-1600,span:3200};
// Reserve the upper half of blue for crop rows. A nonzero margin above
// neutral keeps the darkest row distinct from an unmapped or vetoed cell.
export const fieldRows=new URLSearchParams(globalThis.location?.search).get('fieldRows')!=='0';
export function cropBands(mx,mz){
 const seed=Math.abs(Math.round(mx*17+mz*31));
 return {spacing:10+seed%6,light:221+seed%27,dark:164+seed%23};
}
// Rasterise map polygons once, instead of interpolating integer biome IDs
// across large terrain triangles. R woodland, G meadow, B parcel rows (128 neutral), A detail exclusion.
export function createBjorliGroundMask(cinematic=false,makeMask=(data,n)=>new GroundMap(data,n,n)){
 const {size,min,span}=BJORLI_GROUND_MASK,scale=size/span;
 const make=()=>{const c=document.createElement('canvas');c.width=c.height=size;return c;};
 const paint=(canvas,rings)=>{const c=canvas.getContext('2d');c.fillStyle='white';for(const ring of rings){c.beginPath();ring.forEach(([x,z],i)=>c[i?'lineTo':'moveTo']((x-min)*scale,(z-min)*scale));c.closePath();c.fill();}};
 const forest=make(),grass=make(),exclude=make();
 paint(forest,data.landCover.forest||[]);paint(grass,data.landCover.grass||[]);
 const h=runway.headingDeg*Math.PI/180,s=Math.sin(h),c=Math.cos(h);
 const field=(a,b)=>[runway.centerX+a*s+b*c,runway.centerZ-a*c+b*s];
 for(const side of [-1,1])paint(grass,[[[-425,10*side],[425,10*side],[425,48*side],[-425,48*side]].map(([a,b])=>field(a,b))]);
 paint(exclude,data.landCover.urban||[]);
 const rows=make(),row=rows.getContext('2d');
 row.fillStyle='rgb(128,128,128)';row.fillRect(0,0,size,size);
 for(const ring of data.landCover.agriculture||[]){
  if(ring.length<3)continue;
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  if(Math.max(...xs)<min||Math.min(...xs)>min+span||Math.max(...zs)<min||Math.min(...zs)>min+span)continue;
  // Principal axis of the parcel area, independent of boundary vertex density.
  let area=0,mx=0,mz=0,xx=0,zz=0,xz=0;
  for(let i=0;i<ring.length;i++){
   const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length],w=x*v-u*z;
   area+=w;mx+=(x+u)*w;mz+=(z+v)*w;
   xx+=(x*x+x*u+u*u)*w;zz+=(z*z+z*v+v*v)*w;xz+=(2*x*z+x*v+u*z+2*u*v)*w;
  }
  if(Math.abs(area)<1)continue;
  mx/=3*area;mz/=3*area;
  const angle=.5*Math.atan2(2*(xz/(12*area)-mx*mz), (xx-zz)/(6*area)-mx*mx+mz*mz);
  row.save();row.beginPath();
  ring.forEach(([x,z],i)=>row[i?'lineTo':'moveTo']((x-min)*scale,(z-min)*scale));row.closePath();row.clip();
  row.translate((mx-min)*scale,(mz-min)*scale);row.rotate(angle);
  const radius=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))*scale;
  const bands=cropBands(mx,mz);
  const spacing=(fieldRows?bands.spacing:12+Math.abs(Math.round(mx+mz))%6)*scale;
  for(let y=-radius;y<radius;y+=spacing){
   if(fieldRows){
    // Fill the complete swath first to avoid transparent seams between
    // rotated rectangles, then overlay the return pass and wheel marks.
    row.fillStyle='rgb('+bands.light+',0,0)';
    row.fillRect(-radius,y,2*radius,spacing+1);
    row.fillStyle='rgb('+bands.dark+',0,0)';
    row.fillRect(-radius,y+spacing*.5,2*radius,spacing*.5);
    row.fillStyle='rgb(153,0,0)';
    for(const offset of [-.95,.95])row.fillRect(-radius,y+.25*spacing+offset*scale,2*radius,.42*scale);
    continue;
   }
   row.fillStyle='rgb(204,204,204)';row.fillRect(-radius,y,2*radius,spacing*.5);
   row.fillStyle='rgb(52,52,52)';row.fillRect(-radius,y+spacing*.5,2*radius,spacing*.5);
  }
  row.restore();
 }
 const ctx=exclude.getContext('2d');ctx.strokeStyle=ctx.fillStyle='white';ctx.lineCap='round';
 for(const [x0,z0,x1,z1,width] of data.roads){ctx.lineWidth=(width+2)*scale;ctx.beginPath();ctx.moveTo((x0-min)*scale,(z0-min)*scale);ctx.lineTo((x1-min)*scale,(z1-min)*scale);ctx.stroke();}
 for(const [x,z,w,d] of data.structures){ctx.beginPath();ctx.arc((x-min)*scale,(z-min)*scale,(Math.hypot(w,d)/2+2)*scale,0,Math.PI*2);ctx.fill();}
 function pixels(canvas,blur=0){const target=make(),ctx=target.getContext('2d');ctx.filter=`blur(${blur*size/1024}px)`;ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,size,size).data;}
 // Keep alpha as the full planting and detail veto. Blue values below
 // the darkest parcel row (52) mark wetland away from roads and buildings.
 const hard=cinematic?pixels(exclude,1.2):null;
 paint(exclude,data.landCover.wetland||[]);
 const veto=pixels(exclude),fields=row.getImageData(0,0,size,size).data;
 paint(exclude,data.landCover.agriculture||[]);
 const f=pixels(forest,2.5),g=pixels(grass,1.2),e=pixels(exclude,.4),packed=new Uint8Array(size*size*4);
 for(let i=0;i<packed.length;i+=4){
  packed[i]=f[i+3];packed[i+1]=g[i+3];
  const marsh=hard&&hard[i+3]<4&&veto[i+3]>250&&fields[i]===128;
  packed[i+2]=marsh?0:Math.round(128+(fields[i]-128)*(1-veto[i+3]/255));
  packed[i+3]=e[i+3];
 }
 return makeMask(packed,size);
}
