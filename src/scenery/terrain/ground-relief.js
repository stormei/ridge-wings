import {groundMargins} from './ground-margins.js';
import {swaleCentre} from './drainage.js';
import {smoothstep} from './terrain-math.js';
import {gridSurface} from './terrain-grid-surface.js';
import {regularIndices} from './terrain-morph-kernel.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {bjorliApronTerrainHeight} from '../bjorli/bjorli-apron-height.js';

// A structured-cloneable description for the nearest moving grid. Do not
// transfer the thumbnail itself. The vegetation sampler still owns it.
export function reliefGrid(airport,nearby,photo){
 const strips=[];
 function protect(site,x,z,sx){
  const enlb=site.icao==='ENLB';
  const a=(enlb?BJORLI_RUNWAY.headingDeg:site.headingDeg)*Math.PI/180;
  strips.push({x,z,sx,vaga:site.icao==='VÅGÅ',s:Math.sin(a),c:Math.cos(a),enlb,
   halfWidth:enlb?BJORLI_RUNWAY.widthM/2:Math.max(45,(site.widthM??0)/2),
   length:enlb?BJORLI_RUNWAY.lengthM:site.runwayM});
 }
 protect(airport,0,0,1);
 for(const {site,frame} of nearby)protect(site,frame.x,frame.z,frame.sx);
 return {strips,photo};
}

function hash(i,j){
 let n=Math.imul(i,1597334677)^Math.imul(j,3812015801);
 n=Math.imul(n^(n>>>16),2246822519);
 return (n^(n>>>13))/2147483648;
}
function undulation(x,z){
 const i=Math.floor(x),j=Math.floor(z);
 let a=x-i,b=z-j;
 a*=a*(3-2*a);b*=b*(3-2*b);
 return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
}

// Render geometry only. Preserve the original, fully stitched triangles
// for JSBSim. Relief vanishes inside the overlap with the coarser ring.
// Consumes the completed render buffers. A worker may recycle its private
// copy of baseHeights after all dependants have finished stitching.
export function shapeGround(surface,{relief,segments:n,index,bounds},contactHeights){
 if(!relief)return surface;
 const step=Math.max(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ)/n;
 const coarse=1-smoothstep(step,6,13),fine=1-smoothstep(step,1.7,4.2);
 if(!coarse)return surface;
 const {positions:p,normals}=surface,{photo,strips}=relief;
 const margins=relief.spans&&groundMargins(p,n,relief.spans,photo);
 const edgeCodes=margins&&new Uint16Array((n+1)**2);
 const stride=n+1,guard=Math.max(12,step*2);
 contactHeights??=new Float32Array(stride*stride);
 for(let i=0;i<contactHeights.length;i++)contactHeights[i]=p[3*i+1];
 for(let row=1;row<n;row++){
  const v=Math.min(255,Math.floor(256*row/n));
  for(let col=1;col<n;col++){
   const i=3*(row*stride+col),x=p[i],z=p[i+2];
   const edge=Math.min(x-bounds.minX,bounds.maxX-x,z-bounds.minZ,bounds.maxZ-z);
   if(edge<=guard)continue;
   const k=4*(v*256+Math.min(255,Math.floor(256*col/n)));
   const r=photo[k],g=photo[k+1],b=photo[k+2];
   // Use hue only as coverage. Never turn baked shadows into depressions.
   if(!photo[k+3]||b>g+4||Math.min(r,g,b)>216)continue;
   const live=smoothstep(g-.46*r-.54*b,2,20);
   const rock=smoothstep(1-Math.abs(normals[i+1]),.046,.34);
   let mask=coarse*smoothstep(edge,guard,guard+Math.max(22,step*3)),drain=0,swale=16;
   for(const strip of strips){
    const u=(x-strip.x)/strip.sx,w=z-strip.z;
    if(Math.max(Math.abs(u),Math.abs(w))>strip.length*.5+120)continue;
    const dx=u-(strip.enlb?BJORLI_RUNWAY.centerX:0),dz=w-(strip.enlb?BJORLI_RUNWAY.centerZ:0);
    const across=Math.abs(dx*strip.c+dz*strip.s),along=Math.abs(dx*strip.s-dz*strip.c);
    const clearance=Math.max(across-strip.halfWidth,along-strip.length*.5);
    mask*=smoothstep(clearance,step*1.5,step*1.5+5);
    if(strip.enlb){
     mask*=bjorliApronTerrainHeight(u,w,1);
     // Follow the existing grass drainage swale, breaking up both lips.
     if(across>22&&across<34&&along<410){
      const side=-Math.sign(dx*strip.c+dz*strip.s),station=dx*strip.s-dz*strip.c;
      const centre=swaleCentre(station,side);
      if(side<0&&station>252&&station<402)continue;
      swale=Math.abs(across-centre);
      drain=.115*fine*(1-smoothstep(Math.abs(across-centre),.35,3.1))*(1-smoothstep(along,370,410));
     }
    }
   }
   if(!mask)continue;
   const broad=undulation((.8*x+.6*z)/18,(.8*z-.6*x)/12);
   const small=fine?undulation((.96*x-.28*z)/5.1,(.96*z+.28*x)/4.3):0;
   // Keep graded roads nearly planar, especially on steep hillsides.
   const mineral=smoothstep(Math.abs(r-b)+Math.abs(g-b),3,24);
   const amplitude=.009+.091*live+(.07+.27*mineral)*rock;
   let offset=amplitude*(.71*broad+.29*fine*small)-drain;
   if(margins){
    const idx=i/3,d=margins.road[idx],bank=margins.bank[idx];
    let cut=0,shore=0;
    if(d<10&&bank>3){
     const centre=3.35+.72*broad+.31*small;
     const floor=1-smoothstep(Math.abs(d-centre),.32,2.36);
     const lip=1-smoothstep(Math.abs(d-centre-2.9),0,2.7);
     const depth=margins.photoRoad?.088:.46;
     const open=smoothstep(d,0,1.85)*smoothstep(bank,3,6)*smoothstep(margins.access[idx],0,2.1);
     offset=offset*smoothstep(d,.2,3)+fine*open*depth*(.42*lip-floor)*(.9+.43*broad+.17*small);
     cut=(1-smoothstep(d,6,10))*smoothstep(bank,3,6);
     // Signed road distance, with room under the pavement for interpolation.
     cut*=Math.max(0,Math.min(1,(10-d+.38*broad+.21*small)/12));
     if(margins.photoRoad)cut*=.64;
    }
    if(swale<5){
     cut=Math.max(cut,(1-smoothstep(swale,.25,4.7))*.56);
     offset-=.18*fine*(1-smoothstep(swale,.38,2.4));
    }
    if(bank<13){
     const fan=undulation(x/38,z/38);
     const width=8+3.4*fan+1.7*broad;
     shore=1-smoothstep(bank,0,width);
     if(margins.photoBank)shore*=.53;
     else offset+=fine*smoothstep(bank,1,3)*shore*(.45*small-.28*fan);
    }
    edgeCodes[idx]=Math.round(255*mask*cut)+256*Math.round(255*mask*shore);
   }
   p[i+1]+=mask*offset;
  }
 }
 // Recompute actual normals and bounds including the depressions. The
 // worker will also rebuild any block bounds originally produced by WASM.
 return {...gridSurface(p,index??regularIndices(n),normals),contactHeights,edgeCodes};
}
