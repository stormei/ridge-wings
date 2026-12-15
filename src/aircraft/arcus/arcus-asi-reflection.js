import * as T from 'three';
const nodeName=o=>o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
// Stationary surrounding surfaces, deliberately excluding pilot, glazing,
// instrument faces and distant airframe. All front lenses share this capture.
export function isArcusAsiSurround(mesh,seat=0){
 if(!mesh.isMesh||mesh.userData.glass)return false;
 const n=nodeName(mesh);
 if(seat===1&&/^REAR \| (Headrest cushion|Reclined back cushion|Seat pan cushion|Backrest fabric bound perimeter|Nextel panel coaming)$/.test(n))return true;
 if(seat===1&&/^BATCH \| REAR_COCKPIT \| (Cockpit \| flocked composite|Cockpit precision \| pocket woven cloth|Rubber \| satin)/.test(n))return true;
 return /^(COCKPIT_TUB|COCKPIT_COAMING_[LR]|CANOPY_FRAME_[LR]|CANOPY_SEAL_[LR])$/.test(n)||
  /^FRONT \| (Headrest cushion|Reclined back cushion|Seat pan cushion|Backrest fabric bound perimeter|Nextel panel coaming)$/.test(n)||
  /^BATCH \| FRONT_COCKPIT \| (Cockpit \| flocked composite|Cockpit precision \| pocket woven cloth|Rubber \| satin)/.test(n);
}
// One 128px six-face colour capture, with transparent sky openings. Geometry
// is borrowed; simplified capture materials are retained for event-driven
// lighting refresh. No continuous probe or PMREM generation.
// The source exterior probe still supplies live sky through those openings.
export async function bakeArcusAsiReflection(renderer,model,lights,{isCancelled=()=>false,seat=0}={}){
 model.updateWorldMatrix(true,true);let lens;
 model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'&&o.material.userData.arcusInstrumentSeat===seat)lens=o;});
 const uniforms=lens?.material.userData.arcusAsiReflection;
 if(!uniforms)throw Error('Front Arcus ASI reflection receiver missing');
 const gauge=lens.material.userData.arcusInstrumentLayout[0],probe=new T.Vector3(gauge.x,gauge.y,gauge.z-.0142+.008);
 return bakeInstrumentSurround(renderer,model,lights,{lens,probe,uniforms,isCancelled,include:mesh=>isArcusAsiSurround(mesh,seat),label:`Arcus seat ${seat}`});
}

export async function bakeInstrumentSurround(renderer,model,lights,{lens,probe,uniforms,isCancelled,include,label,resolution=128,materialFactory=null,cullFaces=false,refreshContinuously=false,refreshIntervalMs=1000}){
 model.updateWorldMatrix(true,true);
 const captureRotation=new T.Matrix4(),environmentRotation=new T.Matrix4();
 const inverse=lens.matrixWorld.clone().invert(),scene=new T.Scene(),captureMaterials=new Map(),copies=[],lightCopies=[];let count=0,triangles=0;
 model.traverseVisible(source=>{
  if(!include(source))return;
  const sourceMaterial=source.material;
  // Surrounding radiance needs diffuse colour/contact, not a second expensive
  // PBR/clearcoat/custom-normal shader pipeline. No capture material is shared
  // back to the aircraft, and source textures stay caller-owned.
  if(!captureMaterials.has(sourceMaterial)){
   const material=materialFactory?materialFactory(sourceMaterial):new T.MeshLambertMaterial({color:sourceMaterial.color,map:sourceMaterial.map,aoMap:sourceMaterial.aoMap,aoMapIntensity:sourceMaterial.aoMapIntensity,side:sourceMaterial.side});
   // Pack measured radial depth into the existing alpha channel. Zero is an
   // open sky ray; [0.25,1] is an opaque cockpit hit, with no extra target/pass.
   material.onBeforeCompile=shader=>{
    shader.uniforms.uAsiCaptureEye={value:probe};
    shader.vertexShader='varying vec3 vAsiCapturePoint;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvAsiCapturePoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform vec3 uAsiCaptureEye;varying vec3 vAsiCapturePoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=.25+.75*clamp(length(vAsiCapturePoint-uAsiCaptureEye)/2.5,0.,1.);');
   };
   material.customProgramCacheKey=()=> 'arcus-asi-radial-surround-v1';captureMaterials.set(sourceMaterial,material);
  }
  const copy=new T.Mesh(source.geometry,captureMaterials.get(sourceMaterial));copy.matrixAutoUpdate=false;
  copy.matrix.multiplyMatrices(inverse,source.matrixWorld);copy.frustumCulled=cullFaces;scene.add(copy);copies.push({source,copy});count++;
  triangles+=(source.geometry.index?.count??source.geometry.attributes.position.count)/3;
 });
 for(const source of lights){
  source.updateWorldMatrix(true,false);const light=source.clone();light.layers.set(0);light.castShadow=false;
  light.position.copy(source.getWorldPosition(new T.Vector3()));
  if(source.isHemisphereLight)light.position.applyMatrix3(new T.Matrix3().setFromMatrix4(inverse)).normalize();else light.position.applyMatrix4(inverse);
  if(source.target){light.target=new T.Object3D();light.target.position.copy(source.target.getWorldPosition(new T.Vector3()).applyMatrix4(inverse));scene.add(light.target);}
  scene.add(light);lightCopies.push({source,copy:light});
 }
 const target=new T.WebGLCubeRenderTarget(resolution,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
 target.texture.name=`${label} instruments · local cockpit radiance + radial depth`;
 const camera=new T.CubeCamera(.002,2.5,target);camera.position.copy(probe);scene.add(camera);
 // Compile asynchronously where KHR_parallel_shader_compile is available;
 // the existing cockpit remains usable until this small capture is ready.
 scene.updateMatrixWorld(true);
 try{await renderer.compileAsync?.(scene,camera.children[0]);}
 catch(error){target.dispose();for(const m of captureMaterials.values())m.dispose();scene.clear();throw error;}
 if(isCancelled()){target.dispose();for(const m of captureMaterials.values())m.dispose();scene.clear();return null;}
 syncScene();
 const start=performance.now();
 const previous={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace(),mip:renderer.getActiveMipmapLevel(),clear:renderer.getClearColor(new T.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,tone:renderer.toneMapping,xr:renderer.xr.enabled,shadow:renderer.shadowMap.autoUpdate};
 try{
  renderer.xr.enabled=false;renderer.autoClear=true;renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.NoToneMapping;renderer.setClearColor(0,0);camera.update(renderer,scene);
 }catch(error){target.dispose();for(const m of captureMaterials.values())m.dispose();scene.clear();throw error;}
 finally{
  renderer.setRenderTarget(previous.target,previous.face,previous.mip);renderer.setClearColor(previous.clear,previous.alpha);
  renderer.autoClear=previous.auto;renderer.toneMapping=previous.tone;renderer.xr.enabled=previous.xr;renderer.shadowMap.autoUpdate=previous.shadow;
 }
 const spare=target.clone();spare.texture.name=`${label} instruments · pending lighting`;
 uniforms.texture.value=target.texture;uniforms.previous.value=target.texture;uniforms.blend.value=1;uniforms.ready.value=1;
 let active=target,pending=spare,disposed=false,enabled=true,refreshes=0,faces=6,face=-1,nextCheck=0,lastRefresh=-Infinity,blendStart=-Infinity,stopped=false;
 let blendDuration=400;
 let snapshot=asiLightingSnapshot(lens,lights);
 const cameraFaces=camera.children;
 function syncScene(){
  model.updateWorldMatrix(true,true);inverse.copy(lens.matrixWorld).invert();
  for(const {source,copy}of copies){copy.matrix.multiplyMatrices(inverse,source.matrixWorld);copy.visible=source.visible;}
  if(materialFactory)for(const [source,copy]of captureMaterials){
   copy.color.copy(source.color);if(copy.emissive&&source.emissive){copy.emissive.copy(source.emissive);copy.emissiveIntensity=source.emissiveIntensity;}
   if(copy.envMap&&copy.envMapRotation){
    // The capture scene is aircraft-local; the borrowed weather cube remains
    // world-aligned. Counter-rotate its sampling frame when the aircraft banks.
    captureRotation.extractRotation(inverse);environmentRotation.makeRotationFromEuler(source.envMapRotation);
    copy.envMapRotation.setFromRotationMatrix(captureRotation.multiply(environmentRotation));
   }
  }
  for(const {source,copy}of lightCopies){
   source.updateWorldMatrix(true,false);copy.color.copy(source.color);copy.intensity=source.intensity;
   if(copy.groundColor)copy.groundColor.copy(source.groundColor);
   copy.position.copy(source.getWorldPosition(new T.Vector3()));
   if(source.isHemisphereLight)copy.position.applyMatrix3(new T.Matrix3().setFromMatrix4(inverse)).normalize();else copy.position.applyMatrix4(inverse);
   if(source.target)copy.target.position.copy(source.target.getWorldPosition(new T.Vector3()).applyMatrix4(inverse));
  }
  scene.updateMatrixWorld(true);
 }
 function renderFace(index){
  const state={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace(),mip:renderer.getActiveMipmapLevel(),clear:renderer.getClearColor(new T.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,tone:renderer.toneMapping,xr:renderer.xr.enabled,shadow:renderer.shadowMap.autoUpdate};
  try{
   renderer.xr.enabled=false;renderer.autoClear=true;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=T.NoToneMapping;renderer.setClearColor(0,0);
   pending.texture.generateMipmaps=index===5;renderer.setRenderTarget(pending,index,0);renderer.render(scene,cameraFaces[index]);faces++;
  }finally{
   renderer.setRenderTarget(state.target,state.face,state.mip);renderer.setClearColor(state.clear,state.alpha);renderer.autoClear=state.auto;
   renderer.toneMapping=state.tone;renderer.xr.enabled=state.xr;renderer.shadowMap.autoUpdate=state.shadow;
  }
 }
 return {target,count,triangles,cpuSubmitMs:performance.now()-start,
  get stats(){return {bakes:1+refreshes,faceRenders:faces,refreshing:face>=0,blend:uniforms.blend.value,minRefreshMs:refreshIntervalMs};},
  setEnabled(value){enabled=!disposed&&!!value;uniforms.ready.value=enabled?1:0;},
  update(now,motion=null,weatherBusy=false){
   if(disposed||!enabled||stopped)return false;
   const t=Math.min(1,Math.max(0,(now-blendStart)/blendDuration));
   uniforms.blend.value=motion===null?t:t*t*(3-2*t);
   if(weatherBusy)return false;
   const cadence=motion===null?refreshIntervalMs:refreshIntervalMs*(1.28-.88*motion);
   if(face<0){
    if(uniforms.blend.value<1||now<nextCheck||now-lastRefresh<cadence)return false;
    nextCheck=now+(motion===null?200:80);const current=asiLightingSnapshot(lens,lights);
    if(!refreshContinuously&&!asiLightingChanged(snapshot,current))return false;
    snapshot=current;syncScene();face=0;lastRefresh=now;
   }
   try{renderFace(face++);}catch(error){stopped=true;face=-1;throw error;}
   if(face<6)return false;
   [active,pending]=[pending,active];uniforms.previous.value=pending.texture;uniforms.texture.value=active.texture;
   blendDuration=motion===null?400:330-210*motion;
   uniforms.blend.value=0;blendStart=now;face=-1;refreshes++;return true;
  },
  dispose(){if(disposed)return;disposed=true;uniforms.ready.value=0;uniforms.texture.value=null;uniforms.previous.value=null;
   target.dispose();spare.dispose();for(const m of captureMaterials.values())m.dispose();scene.clear();}
 };
}

// A measured radial distance places the reflection ray on the corresponding
// capture sphere. Repeating with the newly sampled depth refines a near hit.
export function projectArcusAsiRay(origin,direction,probe,depth,target=new T.Vector3()){
 const q=origin.clone().sub(probe),r=direction.clone().normalize(),b=q.dot(r);
 const discriminant=b*b+depth*depth-q.lengthSq();
 if(discriminant<=0)return target.copy(r);
 const t=-b+Math.sqrt(discriminant);if(t<=.002)return target.copy(r);
 return target.copy(q).addScaledVector(r,t).normalize();
}

// Compare in lens coordinates: aircraft turns change the relative sun even
// when world-space daylight is constant. Check at 5 Hz, not per pixel/frame.
export function asiLightingSnapshot(lens,lights){
 lens.updateWorldMatrix(true,false);const inverse=lens.matrixWorld.clone().invert(),rotation=new T.Matrix3().setFromMatrix4(inverse);
 return lights.map(light=>{
  const color=light.color.clone().multiplyScalar(light.intensity),ground=light.groundColor?.clone().multiplyScalar(light.intensity);
  let direction=null,position=null;
  if(light.isDirectionalLight){direction=light.getWorldPosition(new T.Vector3()).sub(light.target.getWorldPosition(new T.Vector3())).applyMatrix3(rotation).normalize();}
  else if(light.isHemisphereLight)direction=light.getWorldPosition(new T.Vector3()).applyMatrix3(rotation).normalize();
  else if(light.isPointLight)position=light.getWorldPosition(new T.Vector3()).applyMatrix4(inverse);
  return {color,ground,direction,position};
 });
}
export function asiLightingChanged(before,after){
 if(before.length!==after.length)return true;
 return after.some((b,i)=>{const a=before[i],colorThreshold=Math.max(.015,Math.hypot(a.color.r,a.color.g,a.color.b)*.08);
  return Math.hypot(a.color.r-b.color.r,a.color.g-b.color.g,a.color.b-b.color.b)>colorThreshold||
   (a.ground&&Math.hypot(a.ground.r-b.ground.r,a.ground.g-b.ground.g,a.ground.b-b.ground.b)>colorThreshold)||
   (a.direction&&a.direction.dot(b.direction)<Math.cos(5*Math.PI/180))||
   (a.position&&a.position.distanceToSquared(b.position)>.0025);
 });
}
