import {isFlightPBR} from './flight-surface.js';
import {trackMePass} from './me-resources.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createWingShadowDepth,wingInSky} from './as33-wing-shadow.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {balanceCabin,apertureGain} from './daylight-balance.js';

// Keep the flight controller's aircraft-fixed light positions. The terrain
// hemisphere must not illuminate the footwell or the backs of the dials.
export const airframeMask=0x40000000;

export function createMeLighting(scene,rig){
 const {sun,sky,bounce,ambient,diffuse,fill,ground}=rig;
 const world=scene.lights[1];
 world.excludeWithLayerMask=airframeMask;
 const hemi=new HemisphericLight('Me indirect',Vector3.Up(),scene);
 const key=new DirectionalLight('Me skylight',Vector3.Down(),scene);
 const lamp=new PointLight('Me canopy bounce',Vector3.Zero(),scene);
 const skyFill=new DirectionalLight('Me fill',Vector3.Down(),scene);
 const groundFill=new DirectionalLight('Me ground',Vector3.Up(),scene);
 const lights=[hemi,key,lamp,skyFill,groundFill];
 for(const light of lights)light.includeOnlyWithLayerMask=airframeMask;
 hemi.specular.set(0,0,0);
 // The Me panel uses the shadowed key for canopy return. Keep the
 // unused point light out of both cockpit and probe shader variants.
 if(rig.panelLighting)lamp.setEnabled(false);
 lamp.range=bounce.distance;
 const {camera,mapSize}=sky.shadow;
 key.shadowMinZ=camera.near;
 key.shadowMaxZ=camera.far;
 key.shadowFrustumSize=camera.right-camera.left;
 const shadows=new ShadowGenerator(mapSize.width??mapSize.x,key);
 shadows.usePercentageCloserFiltering=true;
 shadows.filteringQuality=ShadowGenerator.QUALITY_HIGH;
 // Babylon's half-Z PCF writer scales its depth bias by 0.5. The
 // normal offset belongs on the receiver, in the aircraft vertex shader.
 shadows.bias=-2*sky.shadow.bias;
 const target=shadows.getShadowMap();
 const wingDepth=new URLSearchParams(globalThis.location?.search).get('skylightdepth')!=='0'
  ?createWingShadowDepth(scene):null;
 target.refreshRate=0;
 const draws=[];
 // The panel explicitly casts on both faces. Other rigid solids cast
 // with the opposite winding to their colour pass unless overridden.
 // Keep custom depth shaders (wing bending) and alpha cutouts intact.
 const depthMaterials=new Map();
 function setCaster(mesh,source,sunMap){
  let depth;
  if(isFlightPBR(source)&&!source.alphaTest&&!mesh.material.shadowDepthWrapper){
   const side=source.shadowSide??(source.side===Mesh.DOUBLESIDE?Mesh.DOUBLESIDE:source.side===Mesh.FRONTSIDE?Mesh.BACKSIDE:Mesh.FRONTSIDE);
   if(side!==source.side){
    depth=depthMaterials.get(side);
    if(!depth){
     depth=new Material('Me shadow side '+side,scene);
     depth.backFaceCulling=side!==Mesh.DOUBLESIDE;
     depth.cullBackFaces=side!==Mesh.BACKSIDE;
     depthMaterials.set(side,depth);
    }
   }
  }
  // Both lights see the same bending parts. Sharing their depth shader
  // avoids deferring variant compilation until a part reaches the sun map.
  depth??=wingDepth?.material(mesh,source);
  if(mesh.getMaterialForRenderPass(sunMap.renderPassId)!==depth){
   if(depth&&scene.mePass?.optimized)trackMePass(mesh,sunMap);
   sunMap.setMaterialForRendering(mesh,depth);
  }
  if(mesh.getMaterialForRenderPass(target.renderPassId)!==depth){
   if(depth&&scene.mePass?.optimized)trackMePass(mesh,target);
   target.setMaterialForRendering(mesh,depth);
  }
 }
 let panelEnabled=false,scheduled=0,returnFlux=0;
 function sync(origin=Vector3.ZeroReadOnly,field){
  // Separate direct lobes retain the moving highlights on the rolled
  // bezel and canopy. Only the ambient term belongs to the hemisphere.
  for(const [light,source] of [[skyFill,fill],[groundFill,ground]]){
   const {position:p,target:t,color:c,intensity}=source;
   light.direction.set(t.position.x-p.x,t.position.y-p.y,t.position.z-p.z).normalize();
   light.diffuse.set(c.r,c.g,c.b);
   light.specular.copyFrom(light.diffuse);
   light.intensity=intensity;
  }
  for(const c of ['r','g','b']){
   const base=diffuse.color[c]*diffuse.intensity;
   hemi.diffuse[c]=base+ambient.color[c]*ambient.intensity;
   hemi.groundColor[c]=base+ambient.groundColor[c]*ambient.intensity;
   key.diffuse[c]=sky.color[c];
   lamp.diffuse[c]=bounce.color[c];
  }
  // The broad return follows the sky. The shadowed key below uses the
  // aperture-adjusted direction already shared with the caster camera.
  if(field?.directionalSky){
   const {directionalSky:d,skyTint:t}=field;
   hemi.direction.set(d.x,d.y,d.z);
   hemi.diffuse.r*=t.x;hemi.diffuse.g*=t.y;hemi.diffuse.b*=t.z;
   key.diffuse.r*=.5+.5*t.x;key.diffuse.g*=.5+.5*t.y;key.diffuse.b*=.5+.5*t.z;
  }
  if(atmosphereTier===3&&field?.daylight)balanceCabin(hemi,key,lamp.diffuse,field.daylight);
  if(atmosphereTier===3&&field?.skyIrradiance&&field.daylight&&rig.panelLighting&&scene.mePass?.panelLighting){
   const up=scene.mePass?.localSky?.y??1;
   const gain=apertureGain(field.skyIrradiance,field.daylight.direct,up);
   hemi.diffuse.scaleInPlace(gain);
   hemi.groundColor.scaleInPlace(.24+.76*gain);
   key.diffuse.scaleInPlace(gain);
   lamp.diffuse.scaleInPlace(gain);
   skyFill.intensity*=gain;
   groundFill.intensity*=gain;
  }
  key.specular.copyFrom(key.diffuse);
  lamp.specular.copyFrom(lamp.diffuse);
  key.intensity=sky.intensity;
  // Approximate exitance at a diffuse, upward-facing cushion. Integrate
  // only the broad lights here. The narrow direct beam has its own mask.
  const diffuseFlux=(hemi.diffuse.r+2*hemi.diffuse.g+hemi.diffuse.b)*.25;
  const keyFlux=key.intensity*(key.diffuse.r+2*key.diffuse.g+key.diffuse.b)*.25;
  const floorFlux=(hemi.groundColor.r+2*hemi.groundColor.g+hemi.groundColor.b)*.25;
  returnFlux=Math.min(.85,(.82*keyFlux+.78*diffuseFlux+.22*floorFlux)/Math.PI);
  lamp.intensity=bounce.intensity;
  const p=sky.position,t=sky.target.position,b=bounce.position;
  key.position.set(p.x,p.y,p.z);
  key.direction.set(t.x,t.y,t.z).subtractInPlace(key.position).normalize();
  key.position.subtractInPlace(origin);
  lamp.position.set(b.x,b.y,b.z).subtractInPlace(origin);
  panelEnabled=sky.castShadow&&sky.intensity>0;
  shadows.darkness=panelEnabled?1-sky.shadow.intensity:1;
  draws.length=0;
  // Use the two source cameras for CPU culling. A tiny dial hand can
  // span several texels, and the pilot can look away from its caster.
  sun.shadow.updateMatrices(sun);
  if(panelEnabled)sky.shadow.updateMatrices(sky);
 }
 function casters(bounds,object){
  const direct=sun.shadow.getFrustum(),frustum=sky.shadow.getFrustum();
  // The cockpit also narrows the direct sun map around the pilot.
  // Test the current bend envelope independently for each light.
  return (direct.intersectsSphere(bounds)&&(!panelEnabled||!wingDepth||wingInSky(object,direct))?1:0) |
   (panelEnabled&&frustum.intersectsSphere(bounds)&&(!wingDepth||wingInSky(object,frustum))?2:0);
 }
 // Babylon normally gathers light targets after custom render targets.
 // Run these first so probes, transmission and opaque colour all read
 // the current pose. Render-once prevents a second draw in the light pass.
 function schedule(sunMap){
  scene.flightGraph?.register(sunMap,'shadow');
  if(panelEnabled)scene.flightGraph?.register(target,'shadow');
  sunMap.refreshRate=0;
  if(panelEnabled){
   target.resetRefreshCounter();
   scene.customRenderTargets.unshift(sunMap,target);
   scheduled=2;
  }else{
   scene.customRenderTargets.unshift(sunMap);
   scheduled=1;
  }
 }
 function finish(){
  if(!scheduled)return;
  const [sunMap]=scene.customRenderTargets.splice(0,scheduled);
  sunMap.refreshRate=1;
  scheduled=0;
 }
 return {sync,target,sky,draws,casters,setCaster,schedule,finish,get returnFlux(){return returnFlux;},dispose(){
  finish();
  shadows.dispose();
  wingDepth?.dispose();
  for(const depth of depthMaterials.values())depth.dispose();
  for(const light of lights)light.dispose();
  world.excludeWithLayerMask=0;
 }};
}
