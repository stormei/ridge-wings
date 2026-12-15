import {Matrix4, Vector3, Vector4} from 'three';
import {bakePanelReflection, panelReflectionGLSL} from '../../src/rendering/cockpit/cockpit-panel-reflection.js';

export function createAS33CanopyReflection(visual, aircraft, renderer, lights){
 const panel=visual.model.getObjectByName('Instrument_panel_and_coaming');
 const faces=visual.model.getObjectByName('LX9070_colour_display').parent;
 const sources=new Set();
 for(const root of [faces,panel])root.traverse(mesh=>{
  if(mesh.isMesh&&!/glass/i.test(mesh.name))sources.add(mesh);
 });
 const uniforms={
  uPanelReflection:{value:null},uPanelDepth:{value:null},uPanelDepthRange:{value:new Vector3()},
  uAircraftToPanel:{value:new Matrix4()},uPanelRect:{value:new Vector4()},uPanelPlane:{value:0},
  uPanelReady:{value:0},uPanelMaterialFilter:{value:1},uPanelDetailOnly:{value:0}
 };
 let capture,nextUpdate=0;
 for(const mesh of visual.glass){
  const material=mesh.material,previous=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   Object.assign(shader.uniforms,uniforms);
   shader.fragmentShader=panelReflectionGLSL+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(uPanelReady>.5){
     vec3 eyeDirection=normalize(vViewPosition);
     vec3 ray=reflect(-eyeDirection,normal);
     vec4 hit=panelReflection(-vViewPosition,ray,roughnessFactor);
     vec3 fresnel=F_Schlick(material.specularColorBlended,material.specularF90,clamp(dot(normal,eyeDirection),0.,1.));
     outgoingLight+=hit.a*(hit.rgb*fresnel-reflectedLight.indirectSpecular);
    }
    #include <opaque_fragment>
   `);
  };
  material.customProgramCacheKey=()=>'as33-interior-panel-v1';
  material.needsUpdate=true;
 }
 return {
  update(camera,enabled,now){
   uniforms.uPanelReady.value=enabled?1:0;
   if(!enabled)return;
   if(!capture){
    capture=bakePanelReflection(renderer,aircraft,visual.eye,lights,{panel,captureMesh:mesh=>sources.has(mesh),negativeZ:true,resolution:512});
    uniforms.uPanelReflection.value=capture.target.texture;
    uniforms.uPanelDepth.value=capture.target.depthTexture;
    uniforms.uPanelDepthRange.value.copy(capture.depthRange);
    uniforms.uPanelRect.value.copy(capture.rect);
    uniforms.uPanelPlane.value=capture.planeZ;
    nextUpdate=now+1000;
   }else if(now>=nextUpdate){
    capture.update();
    nextUpdate=now+1000;
   }
   camera.updateWorldMatrix(true,false);
   uniforms.uAircraftToPanel.value.copy(aircraft.matrixWorld).invert().premultiply(capture.aircraftToPanel).multiply(camera.matrixWorld);
  },
  dispose(){capture?.dispose();}
 };
}
