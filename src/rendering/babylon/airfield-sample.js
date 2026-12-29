import {isFlightPBR} from './flight-surface.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';

// BufferAttribute usage follows WebGL STATIC_DRAW.
const StaticDrawUsage=0x88e4;
let localToEye,world,sourceView;

// With one sample per scenery pixel, a static mesh cannot cover a sample
// if either projected interval lies strictly between two pixel centres.
// Use the landscape camera's current jitter, including its subpixel offset.
// Keep the ordinary draw for close views or uncertain bounds.
export function airfieldSample(object, camera, target,clusters){
 const e=target?.activeCamera?.elements;
 const g=object.geometry;
 if(!e||target.samples!==1||e[11]!==-1||e[1]||e[4]||e[3]||e[7]||e[12]||e[13]||e[15]||!object.isMesh||
    object.isSkinnedMesh||object.isInstancedMesh||object.morphTargetInfluences||
    !isFlightPBR(object.material)||object.material.displacementMap||
    object.material.wireframe||g.attributes.position.version)return true;
 world??=Matrix.Identity();
 localToEye??=Matrix.Identity();
 Matrix.FromArrayToRef(object.matrixWorld.elements,0,world);
 const view=camera.view?.m?camera.view:Matrix.FromArrayToRef(camera.matrixWorldInverse.elements,0,sourceView??=Matrix.Identity());
 world.multiplyToRef(view,localToEye);
 const m=localToEye.m;
 if(m[14]>-500)return true;
 if(!g.boundingBox)g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 const x=(max.x+min.x)*.5,y=(max.y+min.y)*.5,z=(max.z+min.z)*.5;
 const rx=(max.x-min.x)*.5,ry=(max.y-min.y)*.5,rz=(max.z-min.z)*.5;
 if(!mayCover(m,e,target,x,y,z,rx,ry,rz))return false;
 return !clusters||clusters.test(g,m,e,target);
}

function mayCover(m,e,target,x,y,z,rx,ry,rz){
 const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
 const dz=Math.abs(m[2])*rx+Math.abs(m[6])*ry+Math.abs(m[10])*rz;
 if(!(depth-dz>500))return true;
 for(let i=0;i<2;i++){
  const scale=e[5*i],size=i===0?target.getRenderWidth():target.getRenderHeight();
  const axis=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];
  const half=Math.abs(m[i])*rx+Math.abs(m[i+4])*ry+Math.abs(m[i+8])*rz;
  const slope=axis/depth;
  // Bound perspective division with the nearest possible depth. Leave
  // extra room for float32 projection and hardware raster rounding.
  const margin=Math.max(.035,size*Math.abs(scale)*.000015);
  const radius=(half+Math.abs(slope)*dz)*Math.abs(scale)*size*.5/(depth-dz)+margin;
  if(radius>=.5)continue;
  const pixel=(1+scale*slope-e[8+i])*size*.5;
  if(Math.abs(pixel-Math.floor(pixel)-.5)>radius)return false;
 }
 return true;
}

// Rotate through the parked aircraft's largest atlases. At most one hardware-clipped
// draw per frame near the view avoids binding all of them again at once. Choose
// the smallest available mesh for each distinct image.
export function largeAirfieldMaps(parts){
 const maps=new Map();
 for(const part of parts){
  const image=part.material?.map?.image;
  if(!(image?.width*image?.height>=2048*2048))continue;
  const previous=maps.get(image);
  if(!previous||previous.geometry.attributes.position.count>part.geometry.attributes.position.count){
   if(!part.geometry.boundingSphere)part.geometry.computeBoundingSphere();
   maps.set(image,part);
  }
 }
 return Array.from(maps.values());
}

// Allow time for a fast bank while staying well outside the jittered
// frustum. This incurs no extra draws with the airfield behind the pilot.
export function approachingView({center,radius},frustum,eye){
 const lead=Math.hypot(center.x-eye.x,center.y-eye.y,center.z-eye.z)*.45;
 let gap=0;
 for(const plane of frustum.planes){
  const n=plane.normal;
  gap=Math.max(gap,-(n.x*center.x+n.y*center.y+n.z*center.z+(plane.d??plane.constant))-radius);
  if(gap>lead)return false;
 }
 return gap>20;
}

// Called only for a preflight mesh past the ordinary eviction age. Keep
// the finite Bjorli club set through a crossing of its visibility radius.
// A sibling runway, a detached subtree or a disposed mesh must not acquire
// additional lifetime. Continue to honor the old visible-airfield policy.
export function retainAirfieldMesh(object,entry,root,enabled){
 const group=entry.airfield;
 if(!group||group.parent!==root||!object.parent||entry.mesh.isDisposed())return false;
 if(!group.visible&&(!enabled||group.name!=='Bjorli authored club facilities'))return false;
 for(let p=object.parent;p;p=p.parent){
  if(p===group)return true;
  if(p===root)return group.visible;
 }
 return false;
}

// Group by centroid for locality, but include every corner of each assigned
// triangle. A triangle can cross many cells. Only the enclosing bounds,
// never the cell limits, are used to exclude a draw.
function triangleBoxes(g){
 const a=g.attributes.position.array,indices=g.index.array;
 if(!g.boundingBox)g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 const sx=4/(max.x-min.x||1),sy=4/(max.y-min.y||1),sz=4/(max.z-min.z||1);
 const bins=new Float64Array(64*6);
 for(let i=0;i<bins.length;i+=6){
  bins.fill(Infinity,i,i+3);
  bins.fill(-Infinity,i+3,i+6);
 }
 const cell=v=>Math.min(3,Math.max(0,Math.floor(v)));
 for(let i=0;i<indices.length;i+=3){
  const j=3*indices[i],k=3*indices[i+1],l=3*indices[i+2];
  const x=(a[j]+a[k]+a[l])/3,y=(a[j+1]+a[k+1]+a[l+1])/3,z=(a[j+2]+a[k+2]+a[l+2])/3;
  if(!Number.isFinite(x+y+z))return null;
  const n=6*(cell((x-min.x)*sx)+4*cell((y-min.y)*sy)+16*cell((z-min.z)*sz));
  for(let t=0;t<3;t++){
   bins[n+t]=Math.min(bins[n+t],a[j+t],a[k+t],a[l+t]);
   bins[n+3+t]=Math.max(bins[n+3+t],a[j+t],a[k+t],a[l+t]);
  }
 }
 let n=0;
 for(let i=0;i<bins.length;i+=6){
  if(bins[i]===Infinity)continue;
  for(let t=0;t<3;t++){
   const lo=bins[i+t],hi=bins[i+3+t];
   bins[n+t]=(lo+hi)*.5;
   bins[n+3+t]=(hi-lo)*.5;
  }
  n+=6;
 }
 return n>6?bins.subarray(0,n):null;
}

function eligible(position,index){
 return position?.itemSize===3&&position.array instanceof Float32Array&&
  !position.normalized&&!position.isInterleavedBufferAttribute&&
  index?.itemSize===1&&(index.array instanceof Uint16Array||index.array instanceof Uint32Array)&&
  !index.normalized&&!index.isInterleavedBufferAttribute&&
  position.version===0&&index.version===0&&
  (position.usage??StaticDrawUsage)===StaticDrawUsage&&(index.usage??StaticDrawUsage)===StaticDrawUsage;
}

// Built once for a preflight set. A weak key avoids holding removed geometry
// alive. Replaced attributes and any published edits fall back to the ordinary
// whole-mesh coverage check without rebuilding during flight.
export function airfieldClusters(parts,stats){
 const cache=new WeakMap(),pending=[];
 for(const object of parts){
  const g=object.geometry;
  if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.morphTargetInfluences||
     g?.isInstancedBufferGeometry||!isFlightPBR(object.material)||!g?.index||g.index.count<3000||g.index.count%3||
     !eligible(g.attributes.position,g.index)||cache.has(g))continue;
  cache.set(g,null);
  pending.push(g);
 }
 pending.sort((a,b)=>b.index.count-a.index.count);
 let remaining=1_000_000;
 for(const g of pending.slice(0,64)){
  if(g.index.count>remaining)continue;
  remaining-=g.index.count;
  const boxes=triangleBoxes(g);
  if(boxes)cache.set(g,{position:g.attributes.position,index:g.index,vertices:g.attributes.position.array,indices:g.index.array,boxes});
 }
 return {test(g,m,e,target){
  const item=cache.get(g);
  if(!item||item.index!==g.index||item.position!==g.attributes.position||
     item.vertices!==item.position.array||item.indices!==item.index.array||
     !eligible(item.position,item.index)||g.drawRange.start!==0||g.drawRange.count!==Infinity)return true;
  const b=item.boxes;
  if(stats)stats.tested++;
  for(let i=0;i<b.length;i+=6){
   if(mayCover(m,e,target,b[i],b[i+1],b[i+2],b[i+3],b[i+4],b[i+5]))return true;
  }
  if(stats){
   stats.skipped++;
   stats.indices+=item.index.count;
  }
  return false;
 }};
}
