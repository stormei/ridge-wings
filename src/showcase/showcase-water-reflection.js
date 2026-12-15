import * as THREE from 'three';

// Composite radiance including cloud occlusion. Physical water also receives
// a premultiplied terrain/coverage pyramid for independent depth-aware filtering.
// Legacy water continues to use only the original composite.
export function createWaterReflectionComposite(size=1024,{gameplay=false,physical=false,separateTerrain=physical}={}){
 const target=new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
 let terrainTarget=separateTerrain?target.clone():null;
 const terrainUniform={value:terrainTarget?.texture??target.texture},separatedUniform={value:separateTerrain?1:0};
 const material=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{sceneMap:{value:null},depthMap:{value:null},cloudMap:{value:null},cloudStrength:{value:0},cloudHighlightControl:{value:gameplay&&!physical?1:0},terrainOnly:{value:0}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v;uniform sampler2D sceneMap,depthMap,cloudMap;uniform float cloudStrength,cloudHighlightControl,terrainOnly;
  void main(){
   vec3 base=texture2D(sceneMap,v).rgb;
   float terrain=1.-step(.999999,texture2D(depthMap,v).r);
   if(terrainOnly>.5){gl_FragColor=vec4(base*terrain,terrain);return;}
   vec4 cloud=texture2D(cloudMap,v);
   // Reflective water should retain cloud structure, not turn bright HDR
   // lobes into broad white stains. Compress only the cloud highlight excess,
   // preserving hue and premultiplication; terrain and sun glitter are untouched.
   vec3 cloudRadiance=cloud.rgb/max(cloud.a,.0001);
   float luminance=dot(cloudRadiance,vec3(.2126,.7152,.0722));
   float shoulder=max(.65,2.2*dot(base,vec3(.2126,.7152,.0722)));
   float excess=max(0.,luminance-shoulder);
   float compressed=min(luminance,shoulder)+excess/(1.+excess/shoulder);
   cloud.rgb*=mix(1.,compressed/max(luminance,.0001),cloudHighlightControl);
   float sky=step(.999999,texture2D(depthMap,v).r);
   float weight=sky*cloudStrength;
   gl_FragColor=vec4(base*(1.-cloud.a*weight)+cloud.rgb*weight,1.);
  }`});
 const geometry=new THREE.PlaneGeometry(2,2),scene=new THREE.Scene(),camera=new THREE.Camera();
 scene.add(new THREE.Mesh(geometry,material));
 return {texture:target.texture,get terrainTexture(){return terrainTarget?.texture??null;},terrainUniform,separatedUniform,
 setSeparated(enabled){
  if(enabled&&!terrainTarget)terrainTarget=target.clone();
  if(!enabled&&terrainTarget){terrainTarget.dispose();terrainTarget=null;}
  terrainUniform.value=terrainTarget?.texture??target.texture;separatedUniform.value=enabled?1:0;
 },render(renderer,colour,depth,clouds){
  const old=renderer.getRenderTarget();
  material.uniforms.sceneMap.value=colour;material.uniforms.depthMap.value=depth;
  // V2 receives the same scene-linear premultiplied cloud radiance as the
  // visible sky. Surface Fresnel is applied later, exactly once.
  material.uniforms.cloudMap.value=clouds??colour;material.uniforms.cloudStrength.value=clouds ? (physical?1:(gameplay?.075:.10)) : 0;
  try{
   material.uniforms.terrainOnly.value=0;
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   if(terrainTarget){material.uniforms.terrainOnly.value=1;renderer.setRenderTarget(terrainTarget);renderer.render(scene,camera);}
  }finally{material.uniforms.terrainOnly.value=0;renderer.setRenderTarget(old);}
 },dispose(){target.dispose();terrainTarget?.dispose();material.dispose();geometry.dispose();}};
}
