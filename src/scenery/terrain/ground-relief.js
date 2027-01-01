import {fieldProfile,roadProfile} from './m84-profiles.js';
import {groundMargins} from './ground-margins.js';
import {adaptiveGrid} from './terrain-adaptive.js';
import {displaceSurface} from '../bjorli/te2-displacement.js';
import {landformCodes} from './landform-codes.js';
import {swaleCentre} from './drainage.js';
import {smoothstep} from './terrain-math.js';
import {gridSurface} from './terrain-grid-surface.js';
import {regularIndices} from './terrain-morph-kernel.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {bjorliApronTerrainHeight} from '../bjorli/bjorli-apron-height.js';

export function uplandStart(latitude,treelineM){
 return (treelineM??Math.max(420,Math.min(2600,1080+55*(62-Math.abs(latitude)))))-140;
}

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
 // Heights in the mesh are relative to the departure elevation. Prefer the
 // site's vegetation limit, with a latitude estimate for unclassified sites.
 const threshold=uplandStart(airport.lat,airport.treelineM)-airport.elevationM;
 const upland=Number.isFinite(threshold)?threshold:Infinity;
 return {strips,photo,upland};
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

// The signed difference from a wider survey stencil separates projecting
// shoulders from hollows. Read the immutable contact copy so no neighbouring
// vertex depends on traversal order. The radius fits inside the seam guard.
function landformHeight(x,z,heights,k,stride,radius,broad,small,live,rock,mineral,fine,medium,alpine,erode){
 const row=stride*radius;
 const curvature=heights[k]-.25*(heights[k-radius]+heights[k+radius]+heights[k-row]+heights[k+row]);
 const shoulder=curvature/(.46+Math.abs(curvature));
 // Follow the local terrain with shallow, branching swales. Domain warp
 // moves the centreline in metres. Erode the floor and raise its banks.
 const fold=undulation((x-.42*z+5*broad)/31,(z+.42*x-4*broad)/19);
 const channel=Math.abs(fold+.33*shoulder+.11*broad);
 const bed=1-smoothstep(channel,.018,.19);
 const levee=1-smoothstep(Math.abs(channel-.27),0,.18);
 const wash=(.12*levee-.32*bed)*medium*(.63-.37*shoulder);
 // Keep gravel and neutral surfaces subdued. Short hummocks disappear
 // before a grid can resolve fewer than two samples across their width.
 const turf=live*(.26*fold+.14*broad+wash+fine*(.18*small+.08*small*small));
 if(!rock&&!alpine)return turf;
 // Broad ledges sit on convex breaks of slope, fissures in concavities.
 // Sheared rock strata stay in the same place across moving grid updates.
 const joint=undulation((x+.62*z+4*fold)/16,(z-.62*x+2*broad)/7);
 const ledge=.47*shoulder+.36*fold+medium*(.36-.76*Math.abs(joint))+.19*fine*small;
 // On exposed slopes, cut troughs only in local concavities and leave
 // the projecting edge of the same stratum intact. Reuse the existing
 // joint and fold samples so no extra noise is evaluated for this pass.
 const split=erode&&rock?medium*rock*mineral*(1-live)*
  (.39*Math.max(0,shoulder)-.52*bed*Math.max(0,-shoulder)-
   .33*(1-smoothstep(Math.abs(joint+.16*fold),.05,.28))):0;
 const mild=turf*(1-rock)+rock*(.34+.66*mineral)*ledge+split;
 if(!alpine)return mild;
 // Frost-fractured outcrops. A broad warped strike is cut across by
 // shorter joints, interrupting each crest instead of repeating parallel
 // ridges. Keep metre-scale facets off grids too coarse to support them.
 const strike=undulation((.86*x+.51*z+7*fold)/32,(.86*z-.51*x+3*broad)/8.5);
 const cap=smoothstep(strike+.3*joint+.18*shoulder,-.05,.33);
 const cleft=1-smoothstep(Math.abs(joint-.12*fold),.015,.24);
 const rib=(1.28*cap-.45-.72*cleft)*medium;
 const broken=.62*shoulder+.43*fold+.37*broad+rib+fine*(.54*small+.28*joint)+split;
 return mild+alpine*(Math.min(2.1,Math.max(-1.7,broken))-mild);
}

// Render geometry only. Preserve the original, fully stitched triangles
// for JSBSim. Relief vanishes inside the overlap with the coarser ring.
// Consumes the completed render buffers. A worker may recycle its private
// copy of baseHeights after all dependants have finished stitching.
export function shapeGround(surface,{relief,segments:n,index,bounds},contactHeights,field){
 if(!relief)return surface;
 const step=Math.max(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ)/n;
 const coarse=1-smoothstep(step,6,13),fine=1-smoothstep(step,1.7,4.2);
 if(!coarse)return surface;
 const {positions:p,normals}=surface,{photo,strips,landform,upland=Infinity}=relief;
 const surveyed=field&&relief.geometryM2&&landform;
 const landscape=landform&&relief.landscapeM84;
 const classes=landscape&&relief.landUse;
 const radius=Math.max(1,Math.round(8/step)),medium=1-smoothstep(step,3,8);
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
   // The inner survey replaces legacy offsets completely. Only the
   // material masks still need the legacy road, swale and bank tests.
   const inside=surveyed&&edge>=45&&Math.max(Math.abs(x),Math.abs(z))<=465;
   if(inside&&!margins)continue;
   const k=4*(v*256+Math.min(255,Math.floor(256*col/n)));
   const r=photo[k],g=photo[k+1],b=photo[k+2];
   // Use hue only as coverage. Never turn baked shadows into depressions.
   if(!photo[k+3]||b>g+4||Math.min(r,g,b)>216)continue;
   const live=smoothstep(g-.46*r-.54*b,2,20);
   const rock=smoothstep(1-Math.abs(normals[i+1]),.046,.34);
   let mask=coarse*smoothstep(edge,guard,guard+Math.max(22,step*3)),drain=0,swale=16,wild=1;
   for(const strip of strips){
    const u=(x-strip.x)/strip.sx,w=z-strip.z;
    if(Math.max(Math.abs(u),Math.abs(w))>strip.length*.5+120)continue;
    const dx=u-(strip.enlb?BJORLI_RUNWAY.centerX:0),dz=w-(strip.enlb?BJORLI_RUNWAY.centerZ:0);
    const across=Math.abs(dx*strip.c+dz*strip.s),along=Math.abs(dx*strip.s-dz*strip.c);
    const clearance=Math.max(across-strip.halfWidth,along-strip.length*.5);
    mask*=smoothstep(clearance,step*1.5,step*1.5+5);
    if(strip.enlb){
     const apron=bjorliApronTerrainHeight(u,w,1);
     mask*=apron;
     // Match the mown area in bjorli-ground.js. Preserve the drainage
     // ditch and shallow base variation even inside the maintained verge.
     wild*=apron*(1-(1-smoothstep(across,36,56))*(1-smoothstep(along,424,466)));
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
   if(!mask||inside&&swale>=5&&margins.road[i/3]>=10&&margins.bank[i/3]>=13)continue;
   const broad=undulation((.8*x+.6*z)/18,(.8*z-.6*x)/12);
   const small=fine?undulation((.96*x-.28*z)/5.1,(.96*z+.28*x)/4.3):0;
   // Keep graded roads nearly planar, especially on steep hillsides.
   const mineral=smoothstep(Math.abs(r-b)+Math.abs(g-b),3,24);
   const amplitude=.009+.091*live+(.07+.27*mineral)*rock;
   let offset=amplitude*(.71*broad+.29*fine*small)-drain;
   // Mapped woodland, wetland and urban cells keep their prior geometry.
   // Aerial colour by itself cannot identify cultivated strips or roads.
   const idx=i/3,kind=classes?classes[idx]:0;
   const shape=landscape&&!inside&&kind!==1&&kind!==5&&kind!==6;
   if(!inside&&landform&&wild&&Math.min(row,col,n-row,n-col)>=radius){
    // Dry heath and bare rock are often ochre or neutral. Fade through
    // patchy snow and onto the lower slopes independently of green cover.
    const alpine=smoothstep(p[i+1]-upland,0,230)*(1-smoothstep(Math.min(r,g,b),158,216));
    offset+=wild*landformHeight(x,z,contactHeights,i/3,stride,radius,broad,small,live,rock,mineral,fine,medium,alpine,shape);
    if(shape&&kind===4&&fine&&margins&&margins.bank[idx]>=13&&margins.road[idx]>=10&&margins.access[idx]>=4){
     // Interior only. Keep field furrows away from the unmapped side of
     // a parcel and taper them as the grid becomes coarser.
     const lateral=stride*radius;
     if(classes[idx-radius]===4&&classes[idx+radius]===4&&classes[idx-lateral]===4&&classes[idx+lateral]===4){
      const prominence=contactHeights[idx]-.25*(contactHeights[idx-radius]+contactHeights[idx+radius]+
       contactHeights[idx-lateral]+contactHeights[idx+lateral]);
      const grade=Math.sqrt(Math.max(0,1-normals[i+1]**2));
      offset+=wild*fine*fieldProfile(.85*x+.53*z,.85*z-.53*x,16,broad,small,grade,prominence,undulation);
     }
    }
   }
   if(margins){
    const d=margins.road[idx],bank=margins.bank[idx];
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
    if(shape&&wild&&fine&&!margins.photoRoad&&d>1&&d<13&&bank>5&&margins.access[idx]>1){
     // Mapped pavement only. Derive cut/fill from the unmodified contact
     // stencil. A driveway crossing keeps the existing smooth landing.
     const grade=Math.sqrt(Math.max(0,1-normals[i+1]**2));
     const lateral=stride*radius;
     const prominence=contactHeights[idx]-.25*(contactHeights[idx-radius]+contactHeights[idx+radius]+
      contactHeights[idx-lateral]+contactHeights[idx+lateral]);
     const w=wild*fine*smoothstep(d,1,2.5)*(1-smoothstep(d,9,13))*
      smoothstep(bank,5,12)*smoothstep(margins.access[idx],1,4);
     offset+=w*(roadProfile(d,broad,small,grade,prominence)-offset);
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
    if(landform){
     // Preserve graded surfaces even where roads cross a mapped bank.
     // Interpolation at coarse pitch needs a wider protected shoulder.
     offset*=smoothstep(margins.access[idx],.5,4)*smoothstep(d,.35,Math.min(5,step+1));
     offset*=smoothstep(bank,.7,3.5);
    }
    edgeCodes[idx]=Math.round(255*mask*cut)+256*Math.round(255*mask*shore);
   }
   p[i+1]+=mask*offset;
  }
 }
 // Recompute actual normals and bounds including the depressions. The
 // worker will also rebuild any block bounds originally produced by WASM.
 const geometryM2=surveyed?displaceSurface(field,p,contactHeights,bounds):null;
 const forms=landform?landformCodes(p,contactHeights,n,step):null;
 // Keep fine normals for shading and conservative bounds on the source
 // surface. Only the render topology changes. Contact stays on the DEM.
 // M8 can use the native metre DTM outside the optional displacement
 // field. Never replace masked shoreline indices with a complete grid.
 const adaptive=(geometryM2||relief.elevationM8)&&relief.adaptive&&
  (!index||index.length===6*n*n)?adaptiveGrid(p,n):null;
 if(adaptive&&geometryM2){
  const {triangles,full,merged2,merged4,maxError}=adaptive;
  geometryM2.adaptive={triangles,full,merged2,merged4,maxError};
 }
 return {...gridSurface(p,index??regularIndices(n),normals),contactHeights,edgeCodes,forms,geometryM2,adaptive};
}
