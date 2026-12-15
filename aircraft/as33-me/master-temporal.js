import {HalfFloatType,Matrix4,ShaderMaterial,Vector2,WebGLRenderTarget} from 'three';

// Reproject in the aircraft frame. The scenery and clouds have their own
// temporal treatment and never enter this history. Alpha holds eye depth (m).
const resolveShader=`
 varying vec2 vUv;
 uniform sampler2D frameColor,frameDepth,history;
 uniform vec2 pixel,historyShift;
 uniform mat4 toPrevious;
 uniform vec2 depthCoefficients;
 uniform bool valid;
 void main(){
  vec3 rgb=texture2D(frameColor,vUv).rgb;
  float z=texture2D(frameDepth,vUv).x*2.-1.;
  float metres=depthCoefficients.y/(z+depthCoefficients.x);
  if(z>=.999999||metres>2.05||metres<=0.){gl_FragColor=vec4(rgb,0.);return;}
  gl_FragColor=vec4(rgb,metres);
  if(!valid)return;
  vec4 clip=toPrevious*vec4(vUv*2.-1.,z,1.);
  if(clip.w<=0.)return;
  // History is centred on the resolved pixel grid.
  // Keep stationary lettering centred on its texel as the sample rotates.
  vec2 uv=clip.xy/clip.w*.5+.5+historyShift;
  if(any(greaterThan(abs(uv-.5),vec2(.499))))return;
  vec4 h=texture2D(history,uv);
  // Undo homogeneous division of this frame to predict previous eye depth.
  if(abs(h.a-clip.w*metres)>.0025+.006*metres)return;
  vec3 a=texture2D(frameColor,vUv+vec2(pixel.x,0.)).rgb;
  vec3 b=texture2D(frameColor,vUv-vec2(pixel.x,0.)).rgb;
  vec3 c=texture2D(frameColor,vUv+vec2(0.,pixel.y)).rgb;
  vec3 d=texture2D(frameColor,vUv-vec2(0.,pixel.y)).rgb;
  vec3 lo=min(rgb,min(min(a,b),min(c,d)));
  vec3 hi=max(rgb,max(max(a,b),max(c,d)));
  vec3 stable=clamp(h.rgb,lo,hi);
  // Short history at moving needle edges, switched pixels, and during pans.
  float change=length(rgb-stable)/(.065+length(hi));
  float travel=length((uv-vUv)/pixel);
  float keep=mix(.68,.10,smoothstep(.07,.43,change))*(1.-smoothstep(3.,20.,travel));
  // Recover local contrast using the same four neighbours. Limit the
  // current sample to their range so the filter cannot add a bright rim,
  // and never feed sharpened history back through the detail filter.
  vec3 detail=rgb-.25*(a+b+c+d);
  vec3 current=clamp(rgb+.40*detail,lo,hi);
  gl_FragColor.rgb=mix(current,stable,keep);
 }`;

const offsets=[[-.125,-.375],[.375,-.125],[.125,.375],[-.375,.125]];
export function cockpitTemporal(){
 const target=()=>new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false});
 let prev=target(),next=target(),valid=false,phase=0,last=null;
 const projection=new Matrix4(),current=new Matrix4(),previous=new Matrix4();
 const jitter=new Vector2(),previousJitter=new Vector2();
 const uniforms={
  frameColor:{value:null},frameDepth:{value:null},history:{value:null},
  pixel:{value:new Vector2()},historyShift:{value:new Vector2()},toPrevious:{value:new Matrix4()},
  depthCoefficients:{value:new Vector2()},valid:{value:false}
 };
 const shader=new ShaderMaterial({name:'Me cockpit temporal resolve',toneMapped:false,depthTest:false,depthWrite:false,
  uniforms,vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:resolveShader});
 return {
  reset(){valid=false;last=null;phase=0;},
  opaque(camera,root,width,height,render){
   if(width!==prev.width||height!==prev.height){
    valid=false;prev.setSize(width,height);next.setSize(width,height);
   }
   if(root!==last)valid=false;
   last=root;
   // Four rotated sub-pixel samples in addition to hardware MSAA. Restore
   // projection before canopy refraction, UI picking, or any world drawing.
   projection.copy(camera.projectionMatrix);
   const [x,y]=offsets[phase++%4],p=camera.projectionMatrix.elements;
   // In perspective projection p[8] and p[9] shift the image by minus half
   // their delta in UV space. Only cancel the intentional sampling offset.
   jitter.set(-.5*x/width,-.5*y/height);
   uniforms.historyShift.value.subVectors(jitter,previousJitter);
   p[8]+=x/width;p[9]+=y/height;
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
   try{
    render();
    current.multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld).premultiply(camera.projectionMatrix);
    uniforms.toPrevious.value.copy(current).invert().premultiply(previous);
    uniforms.depthCoefficients.value.set(p[10],p[14]);
    uniforms.pixel.value.set(1/width,1/height);
   }finally{
    camera.projectionMatrix.copy(projection);
    camera.projectionMatrixInverse.copy(projection).invert();
   }
  },
  resolve(renderer,quad,scene,camera,color,depth){
   uniforms.valid.value=valid;
   uniforms.frameColor.value=color;uniforms.frameDepth.value=depth;uniforms.history.value=prev.texture;
   const saved=quad.material;
   try{quad.material=shader;renderer.setRenderTarget(next);renderer.render(scene,camera);}
   finally{quad.material=saved;}
   previous.copy(current);previousJitter.copy(jitter);valid=true;
   [prev,next]=[next,prev];
   return prev.texture;
  },
  dispose(){prev.dispose();next.dispose();shader.dispose();}
 };
}
