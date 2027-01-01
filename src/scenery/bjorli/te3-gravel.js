import {smoothstep} from '../airfield/ground.js';
import {bankAccess} from './te3-riparian.js';

// The bank follows survey order, so decorrelate neighbouring point seeds
// before choosing individual cuts, scour lobes and their fragment shapes.
function stream(seed){
 let n=Math.imul(seed^(seed>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 n^=n>>>16;
 return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
}

// Spend fewer triangles on the translucent fan and put the saved faces
// into opaque chips instead. Follow the substrate into the water rather
// than lifting the submerged part of the bar to the surface.
function scour(out,ground,px,pz,nx,nz,level,flow,width,random){
 const length=2.3+random()*3.8,skew=random()-.5;
 const bend=2*random()-1,phase=6.28*random();
 for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++){
  const a=i/4,b=j/3;
  const t=a*flow;
  const u=length*a+.18*(random()-.5);
  const v=.38+width*(.29*bend*Math.sin(4*t+phase)+skew*t*.55+b*(.86-.26*t));
  const x=px+nz*u+nx*v,z=pz-nx*u+nz*v;
  const h=ground(x,z);
  const lobe=1-a*a-b*b+.18*Math.sin(7*b-3*t+phase);
  const rise=(.037+.121*random())*lobe;
  const edge=Math.abs(i)===4||Math.abs(j)===3;
  const y=(h??level-1)+rise-(edge?.16:0);
  const dry=smoothstep(y-level,-.09,.61);
  const alpha=smoothstep(rise,0,.068)*smoothstep(lobe,.08,.75);
  const tint=(.24+.41*dry)*(.74+.53*random());
  out.alpha.push(edge||h==null||bankAccess(x,z)?0:.79*alpha);
  const k=out.vertex(x,y,z,tint,tint*(.98-.06*dry),tint*(.94-.19*dry));
  if(i>-4&&j>-3)out.indices.push(k-8,k,k-1,k-8,k-7,k);
 }
}

// The exposed edge of a fractured ledge follows the cut and its buried
// heel follows the actual downhill face. Chips settle on the same plane.
// The smaller pieces use a single skirt buried below the local slope.
function fragment(out,ground,x,y,z,level,nx,nz,r,tilt,slope,warm,tone,random){
 const slab=r>.22;
 const sides=slab?5+Math.floor(2*random()):4;
 const width=.48+.36*random(),height=r*(.38+.49*random());
 const phase=random()*6.283,lean=(random()-.5)*.61;
 const tint=tone*(.49+.54*smoothstep(y+height-level,-.03,.51));
 const start=out.vertex(x-.18*r*nx,y+height,z-.18*r*nz,tint*(1+warm),tint,tint*(.97-warm));
 const stride=slab?2:1;
 for(let j=0;j<sides;j++){
  const a=phase+6.283*(j+.2*random())/sides;
  const u=Math.cos(a),v=Math.sin(a);
  const span=r*(.81+.22*random())/Math.max(Math.abs(u),Math.abs(v));
  const along=span*(u+lean*v),depth=span*(width*v+tilt*u);
  const dx=nz*along+nx*depth,dz=-nx*along+nz*depth;
  const fall=depth*slope;
  const rim=tint*(.55+.39*random());
  const i=start+1+j*stride,k=start+1+(j+1)%sides*stride;
  out.indices.push(start,k,i);
  let heel=y+Math.min(.41*r,fall)-.56*r;
  if(slab){
   const lip=.56+.29*random();
   const h=ground(x+dx,z+dz)??y+fall;
   const top=y+height*(.5+.39*random())+.44*(h-y);
   out.vertex(x+lip*dx,top,z+lip*dz,rim*(1+warm),rim,rim*(.97-warm));
   heel=Math.min(h-.22*r,top-.36*r);
   out.indices.push(i,k,k+1,i,k+1,i+1);
  }
  out.vertex(x+dx,heel,z+dz,.26*rim,.24*rim,.22*rim);
 }
}

// Broad shoulders shed broken plates onto the toe. On shallow stretches
// the flow instead sorts loose shingle into tapering lenses. The tongue
// and outcrop share a strike and mineral tint without a regular spacing.
export function bankGravel(out,fans,ground,point,px,pz,level,flow,gravelly,rise){
 const {nx,nz,step,seed}=point;
 const random=stream(seed^0xb5297a4d);
 const cut=smoothstep(rise,.84,2.8);
 const bar=random()<step*(.014+.24*gravelly);
 if(bar)scour(fans,ground,px,pz,nx,nz,level,flow,1.46+2.48*gravelly,random);
 const fractures=.76+.18*Math.sin(px*.39+pz*.57)+.17*Math.cos(px*.12-pz*.24);
 const breaks=random()<step*(.089+.31*cut)*fractures;
 if(!bar&&!breaks)return;
 const u=(random()-.5)*step,depth=breaks?.64+random()*(1.3+1.42*cut):.4;
 const tilt=(random()-.5)*.53,drift=(random()-.5)*2.4;
 const warm=random()*.16-.061,tint=.54+random()*.47;
 const size=(.48+.6*cut)*(.62+.63*random());
 const spill=breaks?9+Math.floor(4*random()):0;
 const n=spill+(bar?15+Math.floor(4*random()):0);
 for(let j=0;j<n;j++){
  const rng=stream(seed^Math.imul(j+1,0xc2b2ae35));
  const talus=j<spill;
  const t=talus?j/spill:rng();
  const d=talus?depth*(1-t)+(rng()-.5)*.64:.49+(rng()-.5)*(1.2+1.54*gravelly);
  const l=talus?u+t*drift+size*(rng()-.5)*(j===0?.31:2.6):u+flow*(t-.42)*4.8;
  const x=px+nx*d+nz*l,z=pz+nz*d-nx*l;
  const radius=j===0?1:(.22+.58*rng())*(1-.77*t);
  const r=talus?size*radius:.061+(.3-.21*t)*rng()**1.45;
  const y=ground(x,z);
  if(y==null||y+.53*r<level-.04||y>level+4.1||bankAccess(x,z))continue;
  fragment(out,ground,x,y,z,level,nx,nz,r,tilt+(rng()-.5)*.44,cut*.84,warm,tint*(.81+.6*rng()),rng);
 }
}
