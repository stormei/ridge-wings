import {Vector3} from 'three';
import {fractionalTile} from './terrain-grid-source.js';

// Each 2×2 or 4×4 photographic inset stays inside one resident parent. Keep the
// aircraft-centred chain intact for ground contact and turns. Never stitch
// across two different parent meshes, a feather band or the near airfield.
function inside(b,r,gap){
 return b.minX>=r.minX+gap&&b.maxX<=r.maxX-gap&&b.minZ>=r.minZ+gap&&b.maxZ<=r.maxZ-gap;
}
export function focusFits(b,parent,inner){
 if(!parent?.bounds||!inner?.bounds||!parent.mesh?.visible||!inner.mesh?.visible)return false;
 const a=inner.bounds,p=parent.bounds;
 const band=Math.max(90,(p.maxX-p.minX)*.08);
 return inside(b,p,band)&&(b.minX>a.maxX+24||b.maxX<a.minX-24||b.minZ>a.maxZ+24||b.maxZ<a.minZ-24);
}
function boundsAt(ix,iy,zoom,airport,count){
 const half=count/2;
 const n=2**zoom,scale=111320*Math.cos(airport.lat*Math.PI/180);
 const x=i=>(i/n*360-180-airport.lon)*scale;
 const z=i=>(airport.lat-Math.atan(Math.sinh(Math.PI*(1-2*i/n)))*180/Math.PI)*111320;
 return {minX:x(ix-half),maxX:x(ix+half),minZ:z(iy-half),maxZ:z(iy+half)};
}

// March the centre ray against the resident DEM. Allow a slightly lower
// line of sight when the pilot is looking at the horizon. Use the camera's
// actual projection, including zoom, rather than the aircraft heading.
export function focusTarget(eye,dir,horizontalScale,sample){
 const length=Math.hypot(dir.x,dir.z);
 if(length<.25||dir.y>.22)return null;
 const dx=dir.x/length,dz=dir.z/length;
 const pitch=Math.min(dir.y/length,-.055/horizontalScale);
 for(let d=120;d<=10500;d+=Math.max(55,d*.045)){
  const x=eye.x+dx*d,z=eye.z+dz*d;
  const ground=sample(x,z);
  if(!Number.isFinite(ground))continue;
  if(ground>=eye.y+pitch*d){
   if(d<1350)return null;
   return {x,z,d};
  }
 }
 return null;
}

export function chooseFocus({airport,rings,target,horizontalScale,compact=false}){
 if(!target)return null;
 const lon=airport.lon+target.x/(111320*Math.cos(airport.lat*Math.PI/180));
 const lat=airport.lat-target.z/111320;
 let selected=null;
 for(let i=1;i<rings.length;i++){
  const parent=rings[i],inner=rings[i-1];
  if(parent.zoom<13||parent.zoom>15||!parent.bounds)continue;
  const zoom=parent.zoom+(horizontalScale>2.25||parent.zoom===15?2:1);
  const tile=fractionalTile(lat,lon,zoom);
  // Only a 2×2 detail patch fits the narrow band between z16 and z15.
  const count=compact||parent.zoom===15?2:4;
  // The closest grid-aligned tile may overlap the next finer ring.
  for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
   const ix=Math.round(tile.x)+k,iy=Math.round(tile.y)+j;
   const bounds=boundsAt(ix,iy,zoom,airport,count);
   if(target.x<bounds.minX||target.x>bounds.maxX||target.z<bounds.minZ||target.z>bounds.maxZ||
      !focusFits(bounds,parent,inner))continue;
   const miss=Math.hypot((bounds.minX+bounds.maxX)*.5-target.x,(bounds.minZ+bounds.maxZ)*.5-target.z);
   if(miss>target.d*.78/horizontalScale)continue;
   if(!selected||miss<selected.miss){
    selected={ix,iy,zoom,count,parent,inner,bounds,miss,key:zoom+'/'+ix+'/'+iy};
   }
  }
 }
 return selected;
}

// Retain the large inset under magnification. In a wide field, distribute
// the same sixteen tiles over up to four disjoint terrain intersections.
export function focusPlan({airport,rings,camera,sample}){
 const horizontalScale=camera.projectionMatrix.elements[0];
 const forward=camera.getWorldDirection(new Vector3());
 const matrix=camera.matrixWorld?.elements;
 const compact=!!matrix&&horizontalScale<=2.25;
 const plan=[];
 for(const lateral of compact?[0,-.45,.45,-.82,.82]:[0]){
  const dir=lateral?new Vector3().copy(forward).addScaledVector(
    new Vector3().setFromMatrixColumn(camera.matrixWorld,0),lateral/horizontalScale).normalize():forward;
  const target=focusTarget(camera.position,dir,horizontalScale,sample);
  const candidate=chooseFocus({airport,rings,target,horizontalScale,compact});
  if(!candidate)continue;
  const b=candidate.bounds;
  if(plan.some(({bounds:a})=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ))continue;
  candidate.distance=target.d;
  candidate.peripheral=Math.abs(lateral)>.6;
  plan.push(candidate);
  if(plan.length===4)break;
 }
 return plan;
}
const clipName=i=>i?'focusClip'+i:'focusClip';
const identity=options=>options.map(o=>o.key+'@'+o.count+'x'+o.segments).join(',')||null;
// Only refine a compact inset when the native DEM resolves relief missed
// by its regular grid. Probe across one coarse cell in both directions.
// Periphery patches retain their normal map and the cheaper mesh.
// Approximate perspective projection at the ray hit. Keep hysteresis on
// the resident patch. Without a usable projection use the legacy metre gate.
export function focusSegments({count,bounds:b,peripheral,distance},elevation,projection={}){
 const {focalPixels,previousSegments}=projection;
 const base=32*count;
 if(!elevation||count!==2||peripheral)return base;
 const width=b.maxX-b.minX,height=b.maxZ-b.minZ;
 const target=Math.min(112,8*Math.floor(Math.min(width,height)/80));
 if(target<=base)return base;
 const scale=focalPixels/distance;
 const threshold=Number.isFinite(scale)&&scale>0? (previousSegments>base ? .35 : .5)/scale : 1.25;
 const dx=width/(2*base),dz=height/(2*base);
 for(let i=0;i<5;i++)for(let j=0;j<5;j++){
  const x=b.minX+width*(i+.5)/5,z=b.minZ+height*(j+.5)/5;
  const centre=elevation(x,z);
  if(!Number.isFinite(centre))continue;
  for(const [u,v] of [[dx,0],[0,dz]]){
   const a=elevation(x-u,z-v),c=elevation(x+u,z+v);
   if(Number.isFinite(a)&&Number.isFinite(c)&&Math.abs(.5*(a+c)-centre)>threshold)return target;
  }
 }
 return base;
}
export function createTerrainFocus({airport,rings,camera,sample,elevation,renderHeight=()=>0,load,status,publish=()=>{}}){
 let current=[],wanted=null,last=0,since=0,next=0,pending=false,disposed=false;
 const stats={key:null,pending:false,loaded:0,discarded:0,released:0};
 function report(){
  stats.pending=pending;stats.key=identity(current);
  stats.wanted=wanted;stats.settling=pending||stats.key!==wanted;
  stats.patches=current.length;
  if(!current.length){delete stats.parent;delete stats.width;delete stats.segments;delete stats.tiles;}
  status(stats);
 }
 function release(lod){
  if(!lod||lod.released)return;
  lod.released=true;stats.released++;
  if(lod.mesh){
   lod.mesh.removeFromParent();
   const {geometry,material}=lod.mesh;
   geometry.dispose();material.map.dispose();material.userData.elevationNormals?.texture.dispose();material.dispose();
  }
  if(lod.sourceCanvas)lod.sourceCanvas.width=lod.sourceCanvas.height=0;
 }
 function retire(keep=[]){
  current.forEach((lod,i)=>{
   delete lod.receiver[clipName(i)];
   publish(null,i);
   if(!keep.includes(lod))release(lod);
  });
  current=[];
 }
 function valid(lod){
  return !disposed&&!lod.released&&lod.receiver===lod.parent.mesh?.material.userData&&lod.parent.key===lod.parentKey&&
   lod.parent.baseHeights===lod.parentBase&&
   focusFits(lod.bounds,lod.parent,lod.inner);
 }
 function validate(){
  if(current.some(lod=>!valid(lod))){retire();report();}
 }
 async function request(plan,key){
  const staged=[],created=[];
  pending=true;report();
  try{
   for(const option of plan){
    const {parent,inner,zoom,count,ix,iy}=option;
    const prior=current.find(l=>l.key===option.key&&l.count===count&&l.segments===option.segments&&l.parent===parent&&valid(l));
    if(prior){staged.push(prior);continue;}
    const lod={name:'focus',zoom,count,segments:option.segments,normalSize:64*count,fade:.026,lift:parent.lift,
     offset:parent.offset-.25,heightZoom:parent.heightZoom,maxAgl:Infinity,
     parent,inner,receiver:parent.mesh.material.userData,parentKey:parent.key,ix,iy,
     parentBase:parent.baseHeights,focusTreeline:airport.treelineM-airport.elevationM};
    created.push(lod);
    await load(lod);
    if(lod.mesh)lod.mesh.visible=false;
    if(!lod.mesh||lod.key!==option.key||lod.fallbackTiles||!valid(lod)||wanted!==key)return;
    staged.push(lod);
   }
   // Recheck every parent at the same publication boundary. No holes
   // or shadow patches are visible while any sibling is still loading.
   if(staged.some(lod=>!valid(lod)))return;
   retire(staged);
   current=staged;
   created.length=0;
   stats.tiles=0;
   staged.forEach((lod,i)=>{
    const b=lod.bounds;
    lod.mesh.visible=true;
    lod.mesh.material.userData.focusParent=lod.parent;
    lod.receiver[clipName(i)]={minX:b.minX+12,maxX:b.maxX-12,minZ:b.minZ+12,maxZ:b.maxZ-12};
    publish(lod,i);
    stats.tiles+=lod.count**2;
   });
   const first=staged[0];
   stats.loaded++;
   stats.parent=first.parent.zoom;
   stats.width=Math.round(first.bounds.maxX-first.bounds.minX);
   stats.segments=first.segments;
  }finally{
   if(created.length){stats.discarded++;created.forEach(release);}
   pending=false;
   if(!disposed){next=performance.now()+(identity(current)===key?1500:3500);report();}
  }
 }
 function update(now){
  if(disposed||now-last<300)return;
  last=now;
  if(rings.some(r=>!r.mesh?.visible||r.preview))return;
  const plan=focusPlan({airport,rings,camera,sample});
  const focalPixels=.5*renderHeight()*camera.projectionMatrix.elements[5];
  for(const option of plan){
   const prior=current.find(l=>l.key===option.key&&l.count===option.count);
   option.segments=focusSegments(option,elevation,{focalPixels,previousSegments:prior?.segments});
  }
  const key=identity(plan);
  if(key!==wanted){wanted=key;since=now;report();}
  if(now-since<530||pending)return;
  if(!plan.length){if(current.length){retire();report();}return;}
  if(now<next||identity(current)===key||rings.some(r=>r.loading))return;
  request(plan,key).catch(error=>{if(!disposed)console.warn('Terrain focus unavailable',error);});
 }
 return {update,validate,stats,get patches(){return current;},dispose(){disposed=true;retire();}};
}
