// Opt-in diagnostic only; never part of the normal flight UI.
export function inspectWeatherMip(shader){
 const anchor=/((?:distributedWeatherUv\(uv \* localWeatherRepeat \+ localWeatherOffset\)|uv \* localWeatherRepeat \+ localWeatherOffset),\s*)mipLevel/;
 if(!anchor.test(shader))throw Error('Weather mip diagnostic anchor changed');
 return shader.replace(anchor,'$10.0');
}
export function installCloudInspection({effect,camera,reset,nativeShader,authoredCoverage}){
 const panel=document.createElement('div');
 panel.style.cssText='position:fixed;top:145px;left:20px;z-index:9999;background:#102533ee;color:white;padding:12px;font:14px sans-serif';
 panel.innerHTML='<label>Fixed-camera cloud comparison <select aria-label="Cloud inspection"><option value="current">Current — both layers</option><option value="native">Native weather layout — same heights/lighting</option><option value="low">Low population only</option><option value="mid">Tall population only</option><option value="sampling">Both — non-interleaved sampling</option></select></label><div>Flight and cloud drift frozen. Test only; reload without cloudinspect to exit.</div>';
 document.body.append(panel);
 const select=panel.querySelector('select');
 const status=document.createElement('div');panel.append(status);
 for(const [value,label] of [['mip','Weather texture — finest mip'],['march','Fine ray march — expensive test'],['near','Cloud range — 15 km'],['unwarped','Current scale — no distribution warp'],['nohigh','Cumulus only — high layer off'],['lesscoverage','Coverage only — 30% lower'],['nativescale','Native weather scale only'],['nativegeometry','Native layer spacing/depth only']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);
 }
 const savedCamera=camera.clone();
 const aerialOff=document.createElement('option');aerialOff.value='aerialoff';aerialOff.textContent='Distance atmosphere — OFF';select.append(aerialOff);
 const clustersOff=document.createElement('option');clustersOff.value='clustersoff';clustersOff.textContent='Regional cloud clusters — OFF';select.append(clustersOff);
 const oldCoverage=document.createElement('option');oldCoverage.value='oldcoverage';oldCoverage.textContent='Previous coverage response';select.append(oldCoverage);
 for(const [value,label] of [['sun8','Self-shadow test — 8 sun samples'],['nativelight','Takram default scattering — same shapes/exposure'],['fullsampling','Full resolution — no temporal upscaling'],['oldlighting','Previous cinematic lighting'],['phase','Lighting test — Takram accurate phase']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);
 }
 savedCamera.rotateX(.30);
 const view=document.createElement('select');view.setAttribute('aria-label','Cloud inspection viewpoint');
 for(const [value,label] of [['horizon','Original horizon'],['side','Horizon — turn 90°'],['above','Above clouds — looking down']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;view.append(option);
 }
 panel.append(view);
 function apply(){
  reset();
  if(select.value==='sun8')effect.clouds.maxIterationCountToSun=8;
  // Reference @takram/three-clouds 0.7.6 build/shared.js defaults.
  // Preserve density field, layers, sampling budget and scene exposure.
  if(select.value==='nativelight'){
   effect.scatteringCoefficient=1;effect.absorptionCoefficient=0;
   effect.skyLightScale=1;effect.groundBounceScale=1;
   effect.powderScale=.8;effect.powderExponent=150;
   effect.scatterAnisotropy1=.7;effect.scatterAnisotropy2=-.2;effect.scatterAnisotropyMix=.5;
   effect.clouds.accuratePhaseFunction=false;
  }
  if(select.value==='oldlighting'){effect.clouds.minSecondaryStepSize=250;effect.skyLightScale=1.15;}
  if(select.value==='phase')effect.clouds.accuratePhaseFunction=true;
  if(select.value==='oldcoverage'&&authoredCoverage){
   const coverage=effect.cloudsPass.currentMaterial.uniforms.cloudLayerCoverage?.value;
   if(coverage)coverage.x=coverage.y=Math.pow(authoredCoverage(),1.2);
  }
  if(effect.cloudsPass.currentMaterial.uniforms.cloudClusterStrength)effect.cloudsPass.currentMaterial.uniforms.cloudClusterStrength.value=select.value==='clustersoff'?0:1;
  if(effect.cloudsPass.currentMaterial.uniforms.gameplayAerialStrength)effect.cloudsPass.currentMaterial.uniforms.gameplayAerialStrength.value=select.value==='aerialoff'?0:1;
  if(select.value==='native'){
   for(const [material,key] of [[effect.cloudsPass.currentMaterial,'view'],[effect.shadowPass.currentMaterial,'shadow']]){
    material.fragmentShader=nativeShader[key];material.needsUpdate=true;
   }
   effect.localWeatherRepeat.setScalar(100);
   effect.shapeRepeat.setScalar(.0003);
  }
  if(select.value==='low')effect.cloudLayers[1].densityScale=0;
  if(select.value==='mid')effect.cloudLayers[0].densityScale=0;
  if(select.value==='lesscoverage'){
   const coverage=effect.cloudsPass.currentMaterial.uniforms.cloudLayerCoverage?.value;
   if(coverage){coverage.x*=.7;coverage.y*=.7;}
  }
  if(select.value==='nativescale')effect.localWeatherRepeat.setScalar(100);
  if(select.value==='nativegeometry'){
   // Installed Takram CloudLayers.DEFAULT dimensions, translated to the
   // current lower base so terrain clearance remains comparable.
   effect.cloudLayers[0].height=650;
   effect.cloudLayers[1].altitude=effect.cloudLayers[0].altitude+250;
   effect.cloudLayers[1].height=1200;
  }
  if(select.value==='sampling')effect.temporalUpscale=false;
  if(select.value==='fullsampling'){effect.temporalUpscale=false;effect.resolutionScale=1;}
  if(select.value==='near')effect.clouds.maxRayDistance=15000;
  if(select.value==='nohigh')effect.cloudLayers[2].densityScale=0;
  if(select.value==='unwarped')for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
   material.fragmentShader=material.fragmentShader.replace('distributedWeatherUv(uv * localWeatherRepeat + localWeatherOffset),','uv * localWeatherRepeat + localWeatherOffset,');material.needsUpdate=true;
  }
  if(select.value==='mip')for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
   material.fragmentShader=inspectWeatherMip(material.fragmentShader);material.needsUpdate=true;
  }
  if(select.value==='march'){
   effect.clouds.minStepSize=10;
   effect.clouds.maxStepSize=60;
   effect.clouds.perspectiveStepScale=1.0025;
   effect.clouds.maxIterationCount=1800;
  }
  effect.shapeVelocity.setScalar(0);effect.shapeDetailVelocity.setScalar(0);effect.localWeatherVelocity.setScalar(0);
 }
 select.onchange=apply;
 for(const name of ['pointerdown','pointerup','keydown','wheel'])panel.addEventListener(name,event=>event.stopPropagation());
 apply();
 return ()=>{
  // Hold the reference resolution against adaptive gameplay quality changes.
  if(select.value==='fullsampling')effect.resolutionScale=1;
  const p=savedCamera.position,q=savedCamera.quaternion;camera.position.set(p.x,p.y,p.z);camera.quaternion.set(q.x,q.y,q.z,q.w);
  if(view.value==='side')camera.rotateOnWorldAxis(camera.up,Math.PI/2);
  if(view.value==='above'){camera.position.y+=6000;camera.quaternion.set(-Math.SQRT1_2,0,0,Math.SQRT1_2);}
  camera.updateMatrixWorld();
  status.textContent=`Actual march: ${effect.clouds.minStepSize}–${effect.clouds.maxStepSize} m · ${effect.clouds.maxIterationCount} iterations · weather LOD ${effect.cloudsPass.currentMaterial.fragmentShader.includes('localWeatherOffset),\n      0.0')?'0':'automatic'}`;
 };
}
