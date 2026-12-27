// One R8 brick spanning the existing thermal guide. Vertical coordinates
// are fractions of the source depth, so shallow caps retain all 16 slices.
export const slices=16;

export function cumulusBrick(size){
 const plane=size*size,bytes=new Uint8Array(plane*slices);
 const owner=new Int32Array(plane);
 let id=0;
 function reset(){bytes.fill(0);owner.fill(0);id=0;}

 // Rasterize only the bounding box of each tilted ellipsoid. Ownership
 // matches the strongest condensate in the RGBA guide. Each column must
 // have one vertical scale even where separate thermal footprints overlap.
 function stamp(cx,cz,radius,aspect,ca,sa,lean,cross,seed){
  let state=(Math.floor(seed*2147483647)^0x3531a92)>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const xScale=radius*aspect,zScale=radius;
  function lobe(u,v,h,rx,rz,ry,opacity){
   const min=Math.max(0,Math.floor((h-ry)*slices));
   const max=Math.min(slices-1,Math.floor((h+ry)*slices));
   const extentX=Math.hypot(rx*xScale*ca,rz*zScale*sa);
   const extentZ=Math.hypot(rx*xScale*sa,rz*zScale*ca);
   for(let k=min;k<=max;k++){
    const y=(k+.5)/slices;
    const a=(u+y*lean)*xScale,b=(v+y*cross)*zScale;
    const x0=cx+a*ca-b*sa-.5,z0=cz+a*sa+b*ca-.5;
    const left=Math.max(0,Math.ceil(x0-extentX)),right=Math.min(size-1,Math.floor(x0+extentX));
    const bottom=Math.max(0,Math.ceil(z0-extentZ)),top=Math.min(size-1,Math.floor(z0+extentZ));
    const section=1-((y-h)/ry)**2;
    for(let z=bottom;z<=top;z++)for(let x=left;x<=right;x++){
     const i=z*size+x;
     if(owner[i]!==id)continue;
     const du=((x-x0)*ca+(z-z0)*sa)/(rx*xScale);
     const dv=((z-z0)*ca-(x-x0)*sa)/(rz*zScale);
     const t=Math.min(1,(section-du*du-dv*dv)*2.1);
     if(t<=0)continue;
     const j=i+k*plane;
     bytes[j]+=Math.round((255-bytes[j])*opacity*t*t*(3-2*t));
    }
   }
  }
  // A shallow shared base, a displaced growing column and independent
  // side towers. Broad banks have lower, wider shoulders than narrow cells.
  const spread=rand(),turn=rand()*Math.PI*2;
  const split=spread<.48;
  const shift=split ? .39 : .12+.20*rand();
  // A tall paired plume or a shallower wind-spread bank. Offset the
  // last rising pulse across the shoulder instead of stacking domes.
  const peak=split ? .93+.07*rand() : .59+.41*rand();
  const bend=(rand()-.5)*.38;
  const dx=bend*Math.sin(turn),dz=-bend*Math.cos(turn);
  const x=shift*Math.cos(turn),z=shift*Math.sin(turn);
  lobe(-x*.19,-z*.19,.13+.04*rand(),.61+.21*rand(),.52+.24*spread,.17+.07*spread,.79);
  lobe(x*.77,z*.77,.34,.41+.15*spread,.43,.34,.98);
  // Unequal overlapping shoulders bridge the vertical core and side towers.
  lobe(x-.18*Math.sin(turn),z+.18*Math.cos(turn),.51*peak,.29,.32,.26*peak,.92);
  lobe(x+dx,z+dz,.77*peak,.14+.09*rand(),.18,.23*peak,.91);
  if(split){
   lobe(-x,-z,.38,.34,.34,.35,.94);
   lobe(-x*1.16,-z*1.16,.62,.24,.27,.20+.15*rand(),.98);
  }
  lobe(x,z,.62*peak,.22+.14*rand(),.21+.14*rand(),.32*peak,1);
  const count=3+Math.floor(rand()*4);
  for(let i=0;i<count;i++){
   const angle=turn+2.4*(i+1)+rand()*.82;
   const d=.32+.27*rand(),u=d*Math.cos(angle),v=d*Math.sin(angle);
   const top=.26+(split ? .40 : .73)*rand()*(1-.39*spread);
   const r=.19+.16*rand();
   lobe(u*.86,v*.86,.16+.1*rand(),r+.055,r+.04,.13+.10*rand(),.85);
   lobe(u,v,top*.68,r,r*(.72+.59*rand()),top*.32,.96);
   lobe(u+.13*Math.cos(turn),v+.13*Math.sin(turn),top*.79,r*.71,r*.65,top*.21,.84);
  }
 }
 return {bytes,reset,stamp,owner,next:()=>++id};
}

// Record the same source order as the CPU guide. Skip superseded jobs,
// including replies after a switch to a cloudless weather profile.
export function deferredBrick(size,worker){
 const owner=new Int32Array(size*size);
 let stamps=[],version=0,publish=null;
 worker.onmessage=({data})=>{
  if(data.version===version)publish?.(data.bytes);
 };
 return {
  owner,
  reset(){version++;stamps=[];publish=null;},
  next(){return stamps.push(null);},
  stamp(...args){stamps[stamps.length-1]=args;},
  submit(callback){
   publish=callback;
   worker.postMessage({size,owner,stamps,version});
  },
  dispose(){publish=null;worker.terminate();}
 };
}
