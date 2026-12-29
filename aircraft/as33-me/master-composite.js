// Flightline already provides the HDR scene texture and depth to these
// untextured panes via bindForegroundAuthoredTransmission. Three's separate
// transmission render list would capture the empty glass layer and filter it
// into a second, unused mip chain. Keep the physical shader path and supply
// the same optical uniforms directly for this binding's lifetime.
export function useMeComposite(material){
 if(!material.userData.meComposite||!material.transmission||material.transmissionMap||
    material.thicknessMap||material.transparent||material.dispersion)return null;
 const {transmission,defines,onBeforeCompile,customProgramCacheKey}=material;
 material.transmission=0;
 material.defines={...defines,USE_TRANSMISSION:''};
 material.onBeforeCompile=function(shader,renderer){
  onBeforeCompile.call(this,shader,renderer);
  const u=shader.uniforms;
  u.transmission.value=transmission;
  u.thickness.value=this.thickness;
  u.attenuationColor.value.copyFrom(this.attenuationColor);
  u.attenuationDistance.value=this.attenuationDistance;
 };
 material.customProgramCacheKey=()=>customProgramCacheKey.call(material)+'-me-composite';
 material.needsUpdate=true;
 return ()=>{
  Object.assign(material,{transmission,defines,onBeforeCompile,customProgramCacheKey});
  material.needsUpdate=true;
 };
}
