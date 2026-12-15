import * as THREE from 'three';

// Native cubemap storage coordinates, NOT CubeCamera's world-space basis.
// Copying through the camera basis mirrors/rotates texels on several faces.
export function cubeStorageDirection(face,u,v){
 const s=u*2-1,t=v*2-1;
 return [[1,-t,-s],[-1,-t,s],[s,1,t],[s,-1,-t],[s,-t,1],[-s,-t,-1]][face];
}
export const cubeHistoryFragment=`
 varying vec2 uvFace;uniform samplerCube source;uniform int face;
 void main(){
  vec2 p=uvFace*2.-1.;vec3 d;
  if(face==0)d=vec3(1.,-p.y,-p.x);
  else if(face==1)d=vec3(-1.,-p.y,p.x);
  else if(face==2)d=vec3(p.x,1.,p.y);
  else if(face==3)d=vec3(p.x,-1.,-p.y);
  else if(face==4)d=vec3(p.x,-p.y,1.);
  else d=vec3(-p.x,-p.y,-1.);
  gl_FragColor=textureCubeLodEXT(source,d,0.);
 }
`;
const temporalCompositeFragment=`
 varying vec2 uvFace;uniform sampler2D base,clouds;uniform samplerCube history;
 uniform float hasClouds,historyWeight;uniform int face;
 void main(){
  vec3 b=texture2D(base,uvFace).rgb;vec4 c=texture2D(clouds,uvFace)*hasClouds;
  vec3 current=b*(1.-clamp(c.a,0.,1.))+c.rgb;
  if(historyWeight>0.){
   vec2 p=uvFace*2.-1.;vec3 d;
   if(face==0)d=vec3(1.,-p.y,-p.x);else if(face==1)d=vec3(-1.,-p.y,p.x);
   else if(face==2)d=vec3(p.x,1.,p.y);else if(face==3)d=vec3(p.x,-1.,-p.y);
   else if(face==4)d=vec3(p.x,-p.y,1.);else d=vec3(-p.x,-p.y,-1.);
   vec3 before=textureCubeLodEXT(history,d,0.).rgb;
   // Reject history after substantial lighting changes. Small cloud/terrain
   // capture changes are damped in world coordinates, never in screen space.
   float change=abs(log2(max(dot(current,vec3(.2126,.7152,.0722)),.0001)/max(dot(before,vec3(.2126,.7152,.0722)),.0001)));
   current=mix(current,before,historyWeight*(1.-smoothstep(.8,2.,change)));
  }
  gl_FragColor=vec4(current,1.);
 }
`;

// Capture real scene depth and composite premultiplied cloud radiance into
// each cube face. The public cube texture stays unchanged for all materials.
export function createAircraftCloudProbe(size=128,cloudSize=size){
 const history=new THREE.WebGLCubeRenderTarget(size,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,depthBuffer:false});
 const historyMaterial=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{source:{value:null},face:{value:0}},
  vertexShader:'varying vec2 uvFace;void main(){uvFace=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:cubeHistoryFragment
 });
 let captured=false;
 const target=new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(size,size)});
 const material=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{base:{value:target.texture},clouds:{value:target.texture},hasClouds:{value:0},history:{value:history.texture},historyWeight:{value:0},face:{value:0}},
  vertexShader:'varying vec2 uvFace;void main(){uvFace=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:temporalCompositeFragment
 });
 const geometry=new THREE.PlaneGeometry(2,2),scene=new THREE.Scene(),camera=new THREE.Camera();
 const quad=new THREE.Mesh(geometry,material);scene.add(quad);
 return {render(renderer,world,cube,renderClouds,{historyWeight=0,resetHistory=false}={}){
  const oldTarget=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const auto=renderer.autoClear,tone=renderer.toneMapping,shadows=renderer.shadowMap.autoUpdate,xr=renderer.xr.enabled;
  const output=cube.renderTarget,generate=output.texture.generateMipmaps;
  try{
   renderer.autoClear=true;renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.autoUpdate=false;renderer.xr.enabled=false;
   if(cube.coordinateSystem!==renderer.coordinateSystem){cube.coordinateSystem=renderer.coordinateSystem;cube.updateCoordinateSystem();}
   cube.updateMatrixWorld(true);output.texture.generateMipmaps=false;
   // Preserve the previous completed probe before replacing any cube face.
   // Six tiny copies, not six additional weather/terrain renders. Interpolate
   // these snapshots on the canopy so stronger cloud reflections do not jump.
   if(resetHistory)captured=false;
   if(captured){
    quad.material=historyMaterial;historyMaterial.uniforms.source.value=output.texture;
    history.texture.generateMipmaps=false;
    for(let i=0;i<6;i++){
     historyMaterial.uniforms.face.value=i;
     if(i===5)history.texture.generateMipmaps=true;
     renderer.setRenderTarget(history,i);renderer.render(scene,camera);
    }
    quad.material=material;
   }
   material.uniforms.historyWeight.value=captured?THREE.MathUtils.clamp(Number.isFinite(historyWeight)?historyWeight:0,0,.8):0;
   for(let i=0;i<6;i++){
    material.uniforms.face.value=i;
    const view=cube.children[i];renderer.setRenderTarget(target);renderer.render(world,view);
    const clouds=renderClouds(view,cloudSize,target.depthTexture);
    material.uniforms.clouds.value=clouds??target.texture;material.uniforms.hasClouds.value=clouds?1:0;
    if(i===5)output.texture.generateMipmaps=generate;
    renderer.setRenderTarget(output,i);renderer.render(scene,camera);
   }
   output.texture.needsPMREMUpdate=true;
   const previous=captured?history.texture:output.texture;captured=true;return previous;
  }finally{
   quad.material=material;history.texture.generateMipmaps=true;
   output.texture.generateMipmaps=generate;renderer.setRenderTarget(oldTarget,face,mip);
   renderer.autoClear=auto;renderer.toneMapping=tone;renderer.shadowMap.autoUpdate=shadows;renderer.xr.enabled=xr;
  }
 },dispose(){target.dispose();history.dispose();historyMaterial.dispose();material.dispose();geometry.dispose();}};
}
