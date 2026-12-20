import {Matrix4} from 'three';

const localToEye=new Matrix4();

// With one sample per scenery pixel, a static mesh cannot cover a sample
// if either projected interval lies strictly between two pixel centres.
// Use the landscape camera's current jitter, including its subpixel offset.
// Keep the ordinary draw for close views or uncertain bounds.
export function airfieldSample(object, camera, target){
 const e=target?.activeCamera?.elements;
 const g=object.geometry;
 if(!e||target.samples!==1||e[11]!==-1||e[1]||e[4]||e[3]||e[7]||e[12]||e[13]||e[15]||!object.isMesh||
    object.isSkinnedMesh||object.isInstancedMesh||object.morphTargetInfluences||
    !object.material.isMeshStandardMaterial||object.material.displacementMap||
    object.material.wireframe||g.attributes.position.version)return true;
 const m=localToEye.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld).elements;
 if(m[14]>-500)return true;
 if(!g.boundingBox)g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 const x=(max.x+min.x)*.5,y=(max.y+min.y)*.5,z=(max.z+min.z)*.5;
 const rx=(max.x-min.x)*.5,ry=(max.y-min.y)*.5,rz=(max.z-min.z)*.5;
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
 const lead=center.distanceTo(eye)*.45;
 let gap=0;
 for(const plane of frustum.planes){
  gap=Math.max(gap,-plane.distanceToPoint(center)-radius);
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
