// Reference uniforms and GLSL for the pre-WebGPU split-pane regression tests.
// Interactive inspection uses the production Babylon sun optics.
import {Matrix,Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {SmoothStep,Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
// Takram/Bruneton solar angular radius; brightness is calibrated to this scene.
export const SUN_RADIUS=.004675;
export const solarRadianceGLSL=`
 float solarAngle=acos(clamp(dot(d,uSun),-1.,1.));
 float solarAA=max(fwidth(solarAngle),.00008);
 float solarDisk=1.-smoothstep(.004675-solarAA,.004675+solarAA,solarAngle);
 float daylight=smoothstep(-.015,.035,uSun.y);
 vec3 solarColor=mix(vec3(1.,.48,.18),vec3(1.,.96,.87),smoothstep(.01,.3,uSun.y));
 sky+=solarColor*daylight*(solarDisk*32.+.16*exp(-solarAngle*solarAngle/.0025));
`;
export function projectSun(camera,direction){
 const view=Vector3.TransformNormal(new Vector3(direction.x,direction.y,direction.z),Matrix.FromArray(camera.matrixWorldInverse.elements)).normalize();
 const tangent=1/camera.projectionMatrix.elements[5];
 const uv=new Vector2(.5,.5);
 if(view.z<0){uv.set(.5+view.x/-view.z/(2*tangent*camera.aspect),.5+view.y/-view.z/(2*tangent));}
 return {uv,tangent,visible:view.z<0&&direction.y>-.015&&uv.x>0&&uv.x<1&&uv.y>0&&uv.y<1};
}
export function createSunGlare(){
 const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const target={texture:{width:1,height:1}};
 // The solar visibility probe and the display must see the same HDR image.
 const layers={tGlass:{value:null},splitGlass:{value:false}};
 const readScene=`uniform sampler2D tGlass;
 uniform bool splitGlass;
 vec4 readScene(vec2 uv){
  vec4 base=texture2D(tScene,uv);
  if(!splitGlass)return base;
  vec4 glass=texture2D(tGlass,uv);
  return vec4(glass.rgb+base.rgb*(1.-glass.a),base.a);
 }`;
 const uniforms={...layers,tScene:{value:null},sunUv:{value:new Vector2()},sunRadiusUv:{value:new Vector2()},enabled:{value:0}};
 const probe={depthTest:false,depthWrite:false,toneMapped:false,uniforms,vertexShader,
 fragmentShader:`uniform sampler2D tScene;uniform vec2 sunUv,sunRadiusUv;uniform float enabled;
 ${readScene}
 void main(){float visible=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec3 c=readScene(sunUv+vec2(float(x),float(y))*sunRadiusUv*.45).rgb;
  visible+=smoothstep(2.,18.,dot(c,vec3(.2126,.7152,.0722)))/9.;}
  gl_FragColor=vec4(vec3(visible*enabled),1.);}`};
 const scene={children:[{material:probe}]};
 const outputUniforms={...layers,tScene:{value:null},tSunVisibility:{value:target.texture},sunUv:uniforms.sunUv,tanHalfFov:{value:1},aspect:{value:1},glareStrength:{value:1},cinematicFlare:{value:0}};
 const fragmentShader=`uniform sampler2D tScene,tSunVisibility;uniform vec2 sunUv;uniform float tanHalfFov,aspect,glareStrength,cinematicFlare;varying vec2 vUv;
 ${readScene}
 void main(){vec4 sceneColor=readScene(vUv);float visibility=texture2D(tSunVisibility,vec2(.5)).r;
  if(visibility<=0.)gl_FragColor=sceneColor;
  else{
  vec2 delta=(vUv-sunUv)*vec2(aspect,1.)*2.*tanHalfFov;float r=length(delta);
  // Camera optics, not an enlargement of the physical solar disk.
  float glow=9.*exp(-r*r/.00032)+1.45*exp(-r*r/.0035)+.24*exp(-r*r/.055);
  float veil=.12*exp(-r*r/.24);
  float angle=atan(delta.y,delta.x);
  float aperture=pow(abs(cos(angle*3.+.25)),32.)*.16*exp(-r/.095)*smoothstep(.008,.02,r);
  vec3 glare=vec3(1.,.955,.85)*(glow+veil+aperture);
  // Subtle, diffuse lens ghosts follow the sun through the optical centre.
  vec2 lensAxis=sunUv-.5;
  vec2 ghostA=(vUv-(.5-lensAxis*.55))*vec2(aspect,1.);
  vec2 ghostB=(vUv-(.5-lensAxis*1.25))*vec2(aspect,1.);
  float offAxis=smoothstep(.035,.24,length(lensAxis));
  glare+=offAxis*(vec3(.55,.8,.67)*.055*exp(-dot(ghostA,ghostA)/.0018)
          +vec3(.86,.65,.4)*.028*exp(-dot(ghostB,ghostB)/.004));
  // Showcase optics: distinct warm/teal ghosts and a soft halo travel
  // along the sun-to-image-centre axis. Still occluded by the HDR probe.
  if(cinematicFlare>0.){
   vec2 ghostC=(vUv-(.5-lensAxis*1.9))*vec2(aspect,1.);
   float ring=exp(-pow((length(ghostB)-.065)/.009,2.));
   float streak=exp(-abs(delta.x)/.19)*exp(-delta.y*delta.y/.000014);
   float ghosts=smoothstep(.008,.11,length(lensAxis));
   glare+=cinematicFlare*(ghosts*(
     vec3(.46,.78,.63)*.48*exp(-dot(ghostA,ghostA)/.0009)
    +vec3(1.,.55,.23)*.30*exp(-dot(ghostC,ghostC)/.0016)
    +vec3(.65,.77,1.)*.12*ring)
    +vec3(1.,.73,.42)*.32*streak);
  }
  glare*=visibility*glareStrength;
  float attention=exp(-dot((sunUv-.5)*vec2(aspect,1.),(sunUv-.5)*vec2(aspect,1.))*12.);
  // Camera metering darkens the scene; scattered light locally lifts blacks.
  gl_FragColor=vec4(sceneColor.rgb*(1.-.13*visibility*attention)+glare,sceneColor.a);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
 return {outputUniforms,fragmentShader,update(renderer,texture,viewCamera,direction,glassTexture=null){
  layers.tGlass.value=glassTexture;
  layers.splitGlass.value=!!glassTexture;
  const p=projectSun(viewCamera,direction);uniforms.tScene.value=texture;uniforms.sunUv.value.copyFrom(p.uv);
  uniforms.sunRadiusUv.value.set(SUN_RADIUS/(2*p.tangent*viewCamera.aspect),SUN_RADIUS/(2*p.tangent));
  const edge=Math.min(p.uv.x,p.uv.y,1-p.uv.x,1-p.uv.y);
  uniforms.enabled.value=p.visible?SmoothStep(0,1,Clamp(edge/.025)):0;
  outputUniforms.tanHalfFov.value=p.tangent;outputUniforms.aspect.value=viewCamera.aspect;
  const previous=renderer.getRenderTarget(),autoClear=renderer.autoClear;
  try{
   renderer.setRenderTarget(target);renderer.autoClear=true;renderer.render(scene,viewCamera);
  }finally{
   renderer.setRenderTarget(previous);renderer.autoClear=autoClear;
  }
 },dispose(){uniforms.tScene.value=layers.tGlass.value=outputUniforms.tSunVisibility.value=null;}};
}
