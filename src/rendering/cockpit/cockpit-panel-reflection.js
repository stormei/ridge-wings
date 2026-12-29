import {Matrix,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {captureParts,relativePose,renderCapture} from './reflection-capture.js';
export function isPanelReflectionMesh(mesh){
 const n=mesh.name.toLowerCase().replaceAll('.','');
 return mesh.isMesh&&!/glass|shadow|face2/.test(n)&&
  (/^fgi_/.test(n)||/^panel[12]$/.test(n)||mesh.userData.ask21Native===true||mesh.parent?.name==='FLIGHTLINE_SOARING_COMPUTER'||n==='ls8_cockpit_bezellips');
}

// One orthographic colour/depth capture. Keep the coaming and instrument
// depths rather than projecting their entire silhouette onto the dial plane.
// Borrow geometry/materials; never dispose the model.
export function bakePanelReflection(renderer,aircraft,eye,lights,{resolution=1024,panel:providedPanel=null,captureMesh=isPanelReflectionMesh,negativeZ=false}={}){
 aircraft.updateWorldMatrix(true,true);
 let panel=providedPanel;if(!panel)aircraft.traverse(o=>{if(o.isMesh&&(/^panel\.?1$/i.test(o.name)||o.userData.sourceObject==='panelF1'))panel=o;});
 if(!panel)throw new Error('Cockpit reflection panel mesh missing');
 const inverse=Matrix.Invert(relativePose(panel,aircraft));
 if(negativeZ)inverse.multiplyToRef(Matrix.RotationY(Math.PI),inverse);
 const group=captureParts(renderer,aircraft,captureMesh,inverse);
 const {copies,parts,bounds:{min,max}}=group;
 if(!copies.length)throw new Error('Empty cockpit reflection');
 const dial=parts.findIndex(mesh=>/^FGI_ASI_asi(face|base)$/i.test(mesh.name.replaceAll('.','')));
 if(!panel.geometry.boundingBox)panel.geometry.computeBoundingBox();
 const box=panel.geometry.boundingBox;
 let planeZ=copies[dial]?.metadata.center.z??(box.min.z+box.max.z)*.5;
 if(negativeZ)planeZ=-planeZ;
 min.x-=.005;min.y-=.005;max.x+=.005;max.y+=.005;
 const center=min.add(max).scaleInPlace(.5);
 const camera=new FreeCamera('Panel camera',new Vector3(center.x,center.y,max.z+.5),renderer.scene);
 camera.mode=FreeCamera.ORTHOGRAPHIC_CAMERA;
 camera.orthoLeft=min.x-center.x;camera.orthoRight=max.x-center.x;
 camera.orthoBottom=min.y-center.y;camera.orthoTop=max.y-center.y;
 camera.minZ=.01;camera.maxZ=4;
 camera.setTarget(new Vector3(center.x,center.y,planeZ));
 const target=new RenderTargetTexture('LS8_Panel_PlanarReflection',resolution,renderer.scene,
  {type:Constants.TEXTURETYPE_HALF_FLOAT,generateMipMaps:true,generateDepthBuffer:true});
 target.activeCamera=camera;
 target.createDepthStencilTexture();
 let disposed=false;
 function dispose(){
  if(disposed)return;
  disposed=true;target.dispose();camera.dispose();group.dispose();
 }
 function update(){
  if(disposed)return false;
  relativePose(panel,aircraft).invertToRef(inverse);
  if(negativeZ)inverse.multiplyToRef(Matrix.RotationY(Math.PI),inverse);
  group.refresh();
  renderCapture(target,copies);
  return true;
 }
 try{update();}catch(error){dispose();throw error;}
 return {target,copies,count:copies.length,update,dispose,eye:eye.clone(),aircraftToPanel:inverse,
  planeZ,depthRange:new Vector3(camera.position.z,camera.minZ,camera.maxZ),rect:new Vector4(min.x,min.y,max.x,max.y)};
}

export {panelReflectionGLSL} from './panel-reflection-shader.js';

export function bindPanelReflection({uniforms:u},capture){
 u.uPanelReflection.value=capture.target;
 u.uAircraftToPanel.value.copyFrom(capture.aircraftToPanel.m?capture.aircraftToPanel:Matrix.FromArray(capture.aircraftToPanel.elements));
 u.uPanelDepth.value=capture.target.depthStencilTexture;
 const {depthRange:r,rect:b,eye}=capture;
 u.uPanelDepthRange.value.set(r.x,r.y,r.z);
 u.uPanelRect.value.set(b.x,b.y,b.z,b.w);
 u.uPanelPlane.value=capture.planeZ;
 u.uPanelReady.value=1;
 u.uCaptureEye.value.set(eye.x,eye.y,eye.z);
}
