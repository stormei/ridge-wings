import {ReflectionProbe} from '@babylonjs/core/Probes/reflectionProbe.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {captureBounds,captureParts,relativePose,includePart,renderCapture} from './reflection-capture.js';
export function isCockpitCaptureMesh(mesh){
 const name=mesh.name.toLowerCase().replaceAll('.','');
 if(!mesh.isMesh||/glass|pilot|seams|wool/.test(name))return false;
 if(mesh.parent?.name==='FLIGHTLINE_SOARING_COMPUTER')return true;
 if(name==='hatch_grip')return true;
 return /^(fgi_|panel[12]$|interior2?$|noseint$|canopyframeint$|armrest|backrest|headrest|seatcushion|stick|gearlever|speedbrakelever|trimlever|ventilation_lever|battery|button|pushbutton|placard|soaring|gps)/.test(name);
}

// Six colour and six depth views once per load, not a live reflection probe. Geometry and
// materials are borrowed; disposing the capture must not dispose the aircraft.
export function bakeCockpitCube(renderer,aircraft,eye,lights,options={}){
 const captureMesh=options.captureMesh??isCockpitCaptureMesh;
 const enclosureMesh=options.enclosureMesh??(mesh=>/^canopy(glass|window)/i.test(mesh.name.replaceAll('.','')));
 aircraft.updateWorldMatrix(true,true);
 const group=captureParts(renderer,aircraft,captureMesh);
 const {bounds,copies}=group,canopyBounds=captureBounds();
 aircraft.traverse(mesh=>{
  if(!mesh.isMesh||!enclosureMesh(mesh))return;
  const local=relativePose(mesh,aircraft);
  includePart(bounds,mesh,local);
  if(/^canopyglass/i.test(mesh.name.replaceAll('.','')))includePart(canopyBounds,mesh,local);
 });
 if(Number.isFinite(canopyBounds.min.x)){
  bounds.min.x=canopyBounds.min.x;bounds.max.x=canopyBounds.max.x;
  bounds.min.z=canopyBounds.min.z;bounds.max.z=canopyBounds.max.z;
  bounds.max.y=canopyBounds.max.y;
 }
 bounds.min.minimizeInPlace(eye).addInPlaceFromFloats(-.025,-.025,-.025);
 bounds.max.maximizeInPlace(eye).addInPlaceFromFloats(.025,.025,.025);
 const {scene}=renderer;
 const colour=new ReflectionProbe('LS8_ActualCockpit_StaticCapture',options.resolution??2048,scene,true,true,true);
 const depth=new ReflectionProbe('Cockpit radial depth',1024,scene,false,true,true);
 const depthMaterial=new ShaderMaterial('Cockpit distance',scene,{
  vertexSource:'attribute vec3 position; uniform mat4 world,worldViewProjection; varying vec3 point; void main(){vec4 p=vec4(position,1.);point=(world*p).xyz;gl_Position=worldViewProjection*p;}',
  fragmentSource:'precision highp float; varying vec3 point; uniform vec3 eye; void main(){gl_FragColor=vec4(length(point-eye),0.,0.,1.);}'
 },{attributes:['position'],uniforms:['world','worldViewProjection','eye']});
 depthMaterial.setVector3('eye',eye);depthMaterial.backFaceCulling=false;
 colour.position.copyFrom(eye);depth.position.copyFrom(eye);
 const target=colour.cubeTexture,depthTarget=depth.cubeTexture;
 const dispose=()=>{colour.dispose();depth.dispose();};
 try{
  renderCapture(target,copies);
  for(const mesh of copies)mesh.material=depthMaterial;
  renderCapture(depthTarget,copies);
 }catch(error){dispose();throw error;}
 finally{
  target.renderList=[];depthTarget.renderList=[];
  group.dispose();depthMaterial.dispose();
 }
 return {target,depthTarget,count:copies.length,bounds,eye:eye.clone(),dispose};
}
