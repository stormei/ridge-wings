import * as THREE from 'three';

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
 const inverse=new THREE.Matrix4().copy(aircraft.matrixWorld).invert();
 const bounds=new THREE.Box3(),canopyBounds=new THREE.Box3(),localMatrix=new THREE.Matrix4();
 // Include the glass in the enclosure, but never in the captured image.
 aircraft.traverse(mesh=>{
  if(!mesh.isMesh||(!captureMesh(mesh)&&!enclosureMesh(mesh)))return;
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  localMatrix.multiplyMatrices(inverse,mesh.matrixWorld);
  const transformed=mesh.geometry.boundingBox.clone().applyMatrix4(localMatrix);
  bounds.union(transformed);
  if(/^canopyglass/i.test(mesh.name.replaceAll('.','')))canopyBounds.union(transformed);
 });
 // The imported interior includes surfaces extending into the fuselage/tail.
 // Use the canopy footprint for length/width, retaining the cockpit floor.
 if(!canopyBounds.isEmpty()){
  bounds.min.x=canopyBounds.min.x;bounds.max.x=canopyBounds.max.x;
  bounds.min.z=canopyBounds.min.z;bounds.max.z=canopyBounds.max.z;
  bounds.max.y=canopyBounds.max.y;
 }
 bounds.expandByPoint(eye);bounds.expandByScalar(.025);
 const scene=new THREE.Scene(),target=new THREE.WebGLCubeRenderTarget(options.resolution??2048,{
  type:THREE.HalfFloatType,format:THREE.RGBAFormat,generateMipmaps:true,
  minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,
 });
 let count=0;
 aircraft.traverseVisible(mesh=>{
  if(!captureMesh(mesh))return;
  const copy=new THREE.Mesh(mesh.geometry,mesh.material);
  copy.matrixAutoUpdate=false;copy.matrix.multiplyMatrices(inverse,mesh.matrixWorld);
  copy.frustumCulled=false;scene.add(copy);count++;
 });
 for(const source of lights){
  source.updateWorldMatrix(true,false);
  const light=source.clone();light.layers.set(0);light.castShadow=false;
  light.position.copy(source.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));
  if(source.target){light.target=new THREE.Object3D();light.target.position.copy(source.target.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));scene.add(light.target);}
  scene.add(light);
 }
 const camera=new THREE.CubeCamera(.015,8,target);camera.position.copy(eye);scene.add(camera);
 const depthTarget=new THREE.WebGLCubeRenderTarget(1024,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,generateMipmaps:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
 const depthMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{eye:{value:eye}},
  vertexShader:'varying vec3 point;void main(){vec4 p=modelMatrix*vec4(position,1.);point=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader:'uniform vec3 eye;varying vec3 point;void main(){gl_FragColor=vec4(length(point-eye),0.,0.,1.);}',
 });
 const previous={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace(),mip:renderer.getActiveMipmapLevel(),clear:renderer.getClearColor(new THREE.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,tone:renderer.toneMapping,xr:renderer.xr.enabled};
 try{
  renderer.xr.enabled=false;renderer.autoClear=true;renderer.toneMapping=THREE.NoToneMapping;
  renderer.setClearColor(0x000000,0);camera.update(renderer,scene);
  scene.overrideMaterial=depthMaterial;camera.renderTarget=depthTarget;camera.update(renderer,scene);
 }catch(error){target.dispose();depthTarget.dispose();throw error;}
 finally{
  depthMaterial.dispose();
  renderer.setRenderTarget(previous.target,previous.face,previous.mip);
  renderer.setClearColor(previous.clear,previous.alpha);renderer.autoClear=previous.auto;
  renderer.toneMapping=previous.tone;renderer.xr.enabled=previous.xr;
 }
 target.texture.name='LS8_ActualCockpit_StaticCapture';
 return {target,depthTarget,count,bounds,eye:eye.clone()};
}
