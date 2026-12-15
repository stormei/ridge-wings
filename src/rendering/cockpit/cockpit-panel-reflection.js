import * as THREE from 'three';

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
 const inverse=panel.matrixWorld.clone().invert(),scene=new THREE.Scene(),bounds=new THREE.Box3();
 const flip=new THREE.Matrix4().makeRotationY(Math.PI);
 if(negativeZ)inverse.premultiply(flip);
 let count=0,planeZ=null;const copies=[],lightCopies=[];
 aircraft.traverseVisible(mesh=>{
  if(!captureMesh(mesh))return;
  mesh.geometry.computeBoundingBox();const matrix=inverse.clone().multiply(mesh.matrixWorld);
  bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
  if(/^FGI_ASI_asi(face|base)$/i.test(mesh.name.replaceAll('.','')))
   planeZ=mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(matrix).z;
  const copy=mesh.isInstancedMesh?mesh.clone():new THREE.Mesh(mesh.geometry,mesh.material);copy.matrixAutoUpdate=false;copy.matrix.copy(matrix);copy.frustumCulled=false;scene.add(copy);count++;
  copies.push({source:mesh,copy});
 });
 bounds.min.x-=.005;bounds.max.x+=.005;bounds.min.y-=.005;bounds.max.y+=.005;
 planeZ??=panel.geometry.boundingBox.getCenter(new THREE.Vector3()).z;
 if(negativeZ)planeZ=-planeZ;
 for(const source of lights){
  const light=source.clone();light.layers.set(0);light.castShadow=false;
  light.position.copy(source.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));
  if(source.target){light.target=new THREE.Object3D();light.target.position.copy(source.target.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));scene.add(light.target);}
  scene.add(light);
  lightCopies.push({source,copy:light});
 }
 const center=bounds.getCenter(new THREE.Vector3());
 const camera=new THREE.OrthographicCamera(bounds.min.x-center.x,bounds.max.x-center.x,bounds.max.y-center.y,bounds.min.y-center.y,.01,4);
 camera.position.set(center.x,center.y,bounds.max.z+.5);camera.lookAt(center.x,center.y,planeZ);camera.updateMatrixWorld();
 const target=new THREE.WebGLRenderTarget(resolution,resolution,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});
 target.depthTexture=new THREE.DepthTexture(resolution,resolution,THREE.UnsignedIntType);
 let disposed=false;
 function update(){
 if(disposed)return false;
 aircraft.updateWorldMatrix(true,true);inverse.copy(panel.matrixWorld).invert();
 if(negativeZ)inverse.premultiply(flip);
 for(const {source,copy}of copies){
  copy.matrix.multiplyMatrices(inverse,source.matrixWorld);copy.material=source.material;
  copy.visible=source.visible;for(let parent=source.parent;parent&&copy.visible;parent=parent.parent)copy.visible=parent.visible;
 }
 for(const {source,copy}of lightCopies){
  source.updateWorldMatrix(true,false);copy.color.copy(source.color);copy.intensity=source.intensity;
  if(copy.groundColor)copy.groundColor.copy(source.groundColor);
  copy.position.copy(source.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));
  if(source.target)copy.target.position.copy(source.target.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse));
 }
 const previous={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace(),mip:renderer.getActiveMipmapLevel(),clear:renderer.getClearColor(new THREE.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,tone:renderer.toneMapping,xr:renderer.xr.enabled};
 try{renderer.xr.enabled=false;renderer.autoClear=true;renderer.toneMapping=THREE.NoToneMapping;renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,camera);}
 finally{renderer.setRenderTarget(previous.target,previous.face,previous.mip);renderer.setClearColor(previous.clear,previous.alpha);renderer.autoClear=previous.auto;renderer.toneMapping=previous.tone;renderer.xr.enabled=previous.xr;}
 return true;
 }
 try{update();}catch(error){target.dispose();throw error;}
 target.texture.name='LS8_Panel_PlanarReflection';
 return {target,count,update,dispose(){if(!disposed){disposed=true;target.dispose();scene.clear();}},eye:eye.clone(),aircraftToPanel:inverse.clone().multiply(aircraft.matrixWorld),planeZ,depthRange:new THREE.Vector3(camera.position.z,camera.near,camera.far),rect:new THREE.Vector4(bounds.min.x,bounds.min.y,bounds.max.x,bounds.max.y)};
}

export const panelReflectionGLSL=`
 uniform sampler2D uPanelReflection;
 uniform sampler2D uPanelDepth;
 uniform vec3 uPanelDepthRange;
 uniform mat4 uAircraftToPanel;
 uniform vec4 uPanelRect;
 uniform float uPanelPlane,uPanelReady,uPanelMaterialFilter;
 uniform float uPanelDetailOnly;
 vec2 panelUV(vec2 point){
  // Model-space hit coordinates map 1:1 to the measured capture. No artistic
  // resize: resizing colour/depth together invents a different cockpit.
  return (point-uPanelRect.xy)/(uPanelRect.zw-uPanelRect.xy);
 }
 vec4 panelReflection(vec3 origin,vec3 direction,float surfaceRoughness){
  vec3 p=(uAircraftToPanel*vec4(origin,1.)).xyz;
  vec3 d=mat3(uAircraftToPanel)*direction;
  if(abs(d.z)<1e-6)return vec4(0.);
  float t=(uPanelPlane-p.z)/d.z;
  if(t<=.002)return vec4(0.);
  vec2 uv;float surfaceZ=uPanelPlane;
  // Fixed, bounded iterations: no per-frame capture or long ray march.
  // Solve against the measured front surface, not an enlarged flat proxy.
  for(int i=0;i<5;i++){
   uv=panelUV(p.xy+d.xy*t);
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
   float depth=texture2D(uPanelDepth,uv).r;
   if(depth>=.99999)return vec4(0.);
   surfaceZ=uPanelDepthRange.x-mix(uPanelDepthRange.y,uPanelDepthRange.z,depth);
   float nextT=(surfaceZ-p.z)/d.z;
   if(nextT<=.002)return vec4(0.);
   t=nextT;
  }
  uv=panelUV(p.xy+d.xy*t);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  float depth=texture2D(uPanelDepth,uv).r;
  float hitZ=uPanelDepthRange.x-mix(uPanelDepthRange.y,uPanelDepthRange.z,depth);
  // Reject discontinuity/non-converging rays instead of stretching a gauge
  // across empty glass at the boundary of the curved coaming.
  if(depth>=.99999||abs(hitZ-(p.z+d.z*t))>.008)return vec4(0.);
  float confidence=mix(1.,1.-smoothstep(.002,.008,abs(hitZ-(p.z+d.z*t))),uPanelMaterialFilter);
  // Filter reflected detail by acrylic roughness, not by moving screen
  // derivatives. Clean regions stay readable; touch marks soften the image.
  float reflectionMip=1.+uPanelMaterialFilter*clamp((surfaceRoughness-.025)*22.,0.,2.5);
  vec4 sampleColor=texture2DLodEXT(uPanelReflection,uv,reflectionMip);
  float edge=smoothstep(0.,.008,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  vec3 panelRadiance=sampleColor.rgb/max(sampleColor.a,.001);
  if(uPanelDetailOnly>.5){
   vec4 broad=texture2DLodEXT(uPanelReflection,uv,5.5);
   panelRadiance=max(panelRadiance-broad.rgb/max(broad.a,.001),vec3(0.));
  }
  return vec4(panelRadiance,sampleColor.a*edge*confidence);
 }
`;

export function bindPanelReflection(material,capture){
 material.uniforms.uPanelReflection.value=capture.target.texture;material.uniforms.uAircraftToPanel.value.copy(capture.aircraftToPanel);
     material.uniforms.uPanelDepth.value=capture.target.depthTexture;material.uniforms.uPanelDepthRange.value.copy(capture.depthRange);
     material.uniforms.uPanelRect.value.copy(capture.rect);material.uniforms.uPanelPlane.value=capture.planeZ;material.uniforms.uPanelReady.value=1;material.uniforms.uCaptureEye.value.copy(capture.eye);
}
