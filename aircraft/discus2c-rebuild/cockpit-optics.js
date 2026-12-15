import * as T from 'three';

export function createDiscusCanopyGlass(source,definition){
 const material=new T.MeshPhysicalMaterial({name:definition.name,color:source.color,
  metalness:0,roughness:.09,transmission:1,ior:1.49,thickness:.0025,
  envMapIntensity:1,side:T.DoubleSide});
 material.userData={...source.userData,discusCanopy:true,
  shaderAdaptation:'Clear acrylic: physical Fresnel, thin transmission, source micro-detail and smudge roughness; live sky and cockpit reflections.'};
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
   '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+0.012,0.012,1.0);');
 };
 material.customProgramCacheKey=()=> 'discus-clear-acrylic-v1';
 return material;
}

// The dial already exists behind the source lens. Composite only reflected
// radiance over it: a second transmission pass cannot see that foreground dial.
export function createDiscusInstrumentGlass(source,definition,{navigation=false,display=null,polished=false}={}){
 const p=definition.pbrMetallicRoughness??{},mask=definition.extensions?.ASOBO_material_kitty_glass?.glassReflectionMaskFactor??1;
 const profile=navigation?'nav':display,screen=Boolean(profile);
 const reflectionMask=polished?(screen?.78:1):profile==='nav'?.5:profile==='vario'?.6:profile==='radio'?.5:mask;
 const material=new T.MeshPhysicalMaterial({name:definition.name,color:0x000000,metalness:0,
  roughness:polished?(screen?.085:.065):screen?(profile==='radio'?.18:.22):(p.roughnessFactor??.13),ior:1.52,specularIntensity:reflectionMask,
  specularColor:source.color,transparent:true,opacity:1,depthWrite:false,side:T.FrontSide});
 material.userData={...source.userData,instrumentGlass:true,navigationGlass:navigation,displayGlass:profile,
  shaderAdaptation:'Thin dielectric reflection over the original dial; source roughness, tint and reflection mask retained.'};
 material.onBeforeCompile=shader=>{
  shader.uniforms.discusLensMask={value:reflectionMask};
  if(screen&&!polished)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(.12+roughnessFactor*.45,.12,.25);');
  shader.fragmentShader='uniform float discusLensMask;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   float lensFacing=clamp(dot(normal,geometryViewDir),0.0,1.0);
   float lensFresnel=0.04258+0.95742*pow(1.0-lensFacing,5.0);
   float lensAlpha=clamp(lensFresnel*discusLensMask,0.0001,1.0);
   // Standard alpha blending multiplies this radiance by alpha once below.
   outgoingLight=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)/lensAlpha;
   diffuseColor.a=lensAlpha;
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=> 'discus-thin-instrument-glass-v4-'+profile+'-'+polished;
 return material;
}

// The LCD emits independently of sunlight. Preserve dark pixels while the real
// cover lens supplies reflections; a narrow edge falloff seats it below the bezel.
export function createDiscusDisplayBacklight(texture,profile='nav'){
 const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
 material.userData.navigationBacklight=profile==='nav';material.userData.displayBacklight=profile;
 const edge=profile==='radio'?.8:profile==='vario'?.7:.63,offAxis=profile==='radio'?.8:.72;
 const tint=profile==='radio'?new T.Color(1,.995,.965):profile==='vario'?new T.Color(.965,.99,1):new T.Color(1,1,1);
 material.onBeforeCompile=shader=>{
  shader.uniforms.lcdEdgeLevel={value:edge};shader.uniforms.lcdOffAxis={value:offAxis};shader.uniforms.lcdWhitePoint={value:tint};
  shader.vertexShader='varying vec3 vLcdNormal; varying vec3 vLcdEye;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vLcdNormal=normalize(normalMatrix*normal);vLcdEye=-mvPosition.xyz;`);
  shader.fragmentShader='uniform float lcdEdgeLevel; uniform float lcdOffAxis; uniform vec3 lcdWhitePoint; varying vec3 vLcdNormal; varying vec3 vLcdEye;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 lcdEdge=min(vMapUv,1.0-vMapUv);
   float lcdSeat=smoothstep(0.0,.035,min(lcdEdge.x,lcdEdge.y));
   float lcdFacing=abs(dot(normalize(vLcdNormal),normalize(vLcdEye)));
   float lcdBacklight=mix(lcdOffAxis,1.0,smoothstep(.25,.95,lcdFacing));
   outgoingLight*=mix(lcdEdgeLevel,1.0,lcdSeat)*lcdBacklight*(.98+.02*vMapUv.y)*lcdWhitePoint;
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=> 'discus-display-backlight-v2-'+profile;
 return material;
}

export function createDiscusNavigationBacklight(texture){return createDiscusDisplayBacklight(texture,'nav');}

export function discusPanelEmission(settings,state,busPowered){
 if(!busPowered)return 0;
 return settings.intensity*(settings.role==='cockpit'?Number(state.panelLight):Number(state.navLights));
}

export function discusCockpitLighting(cockpit,base){
 return cockpit?{...base,fill:.075,bounce:.05,ambient:.16,diffuse:.20,sky:3.1,canopyBounce:.42}:base;
}

// Use the imported fixture's measured position. The lamp moves with the
// airframe and fades with the existing electrical switch, never the camera.
export function createDiscusPanelLamp(root){
 const fixture=root.getObjectByName('Glare_Light_On');if(!fixture)return null;
 root.updateWorldMatrix(true,true);
 const position=root.worldToLocal(fixture.getWorldPosition(new T.Vector3()));
 const spot=new T.SpotLight(0xffdcb4,0,.35,Math.PI/4,.65,2);
 spot.name='Discus glare shield panel lamp';spot.position.copy(position).add(new T.Vector3(0,-.003,-.008));
 spot.target.position.copy(position).add(new T.Vector3(0,-.22,.035));
 const bounce=new T.PointLight(0xffdcb4,0,.9,2);bounce.position.copy(spot.position);
 bounce.name='Discus panel lamp indirect bounce';
 for(const light of [spot,bounce]){light.layers.enable(1);light.layers.enable(2);}
 root.add(spot,spot.target,bounce);let level=0;
 return {spot,bounce,update(dt,state,busPowered){
  const target=Number(busPowered&&state.panelLight);
  level=T.MathUtils.damp(level,target,8,Math.max(0,dt));
  spot.intensity=.075*level;bounce.intensity=.004*level;
 },dispose(){spot.removeFromParent();spot.target.removeFromParent();bounce.removeFromParent();spot.dispose();bounce.dispose();}};
}
