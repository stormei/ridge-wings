import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';

// Accumulate from the local nodes. Subtracting two floating-point world
// positions several kilometres from the origin loses dial-scale detail.
export function relativePose(part,root){
 const result=Matrix.Identity();
 for(let p=part;p!==root;p=p.parent){
  if(!p)throw new Error('Reflection source outside aircraft');
  if(p.matrixAutoUpdate)p.updateMatrix();
  result.multiplyToRef(p.local,result);
 }
 return result;
}
export function captureBounds(){
 return {min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity)};
}
export function includePart(bounds,part,matrix){
 const shape=part.geometry;
 if(!shape.boundingBox)shape.computeBoundingBox();
 const {min:a,max:b}=shape.boundingBox,p=new Vector3();
 for(let i=0;i<8;i++){
  Vector3.TransformCoordinatesFromFloatsToRef(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z,matrix,p);
  bounds.min.minimizeInPlace(p);
  bounds.max.maximizeInPlace(p);
 }
 return Vector3.TransformCoordinates(a.add(b).scaleInPlace(.5),matrix);
}

export function captureParts(renderer,root,select,frame=Matrix.Identity()){
 const copies=[],parts=[],bounds=captureBounds();
 function sync(part,mesh){
  const pose=relativePose(part,root).multiply(frame);
  mesh.freezeWorldMatrix(pose);
  mesh.material=renderer.materials.get(part.material,part);
  mesh.isVisible=part.visible;
  return pose;
 }
 try{
  root.traverseVisible(part=>{
   if(!select(part))return;
   const mesh=new Mesh('Capture '+part.name,renderer.scene);
   copies.push(mesh);
   mesh.layerMask=0;
   mesh.alwaysSelectAsActiveMesh=true;
   renderer.geometry.sync(mesh,part);
   parts.push(part);
   mesh.metadata={center:includePart(bounds,part,sync(part,mesh))};
  });
 }catch(e){for(const mesh of copies)mesh.dispose();throw e;}
 return {bounds,copies,parts,refresh(){parts.forEach((part,i)=>sync(part,copies[i]));},
  dispose(){for(const mesh of copies)mesh.dispose();}};
}

export function renderCapture(target,copies){
 target.renderList=copies;
 target.clearColor=new Color4(0,0,0,0);
 const scene=target.getScene(),camera=scene.activeCamera;
 const engine=scene.getEngine(),previous=engine._currentRenderTarget;
 try{
  for(const mesh of copies)mesh.layerMask=0x0fffffff;
  target.render(false);
 }finally{
  for(const mesh of copies)mesh.layerMask=0;
  scene.activeCamera=camera;
  if(previous)engine.bindFramebuffer(previous);
  else engine.restoreDefaultFramebuffer();
 }
}
