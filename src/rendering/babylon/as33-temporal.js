import {Matrix4} from 'three';
import {Matrix,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';

const offsets=[[-.125,-.375],[.375,-.125],[.125,.375],[-.375,.125]];
const fullscreen=`
attribute position:vec3f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 vertexOutputs.position=vec4f(vertexInputs.position.xy,0.,1.);
}`;

// Render just the rigid aircraft's eye depth. This keeps multisampling on
// the colour buffer without depending on a multisampled depth resolve.
const depthVertex=`
attribute position:vec3f;
uniform worldViewProjection:mat4x4f;
uniform shift:vec4f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 let p=uniforms.worldViewProjection*vec4f(vertexInputs.position,1.);
 vertexOutputs.position=p-vec4f(uniforms.shift.xy*p.w,0.,0.);
}`;
const depthFragment=`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 fragmentOutputs.color=vec4f(1./fragmentInputs.position.w,0.,0.,1.);
}`;

// Port of aircraft/as33-me/master-temporal.js. History alpha carries eye
// depth. Sky and scenery are copied exactly, even on head movement.
export const cockpitResolveWGSL=`
var meFrame:texture_2d<f32>;
var meDepth:texture_2d<f32>;
var meHistory:texture_2d<f32>;
var meHistorySampler:sampler;
uniform toPrevious:mat4x4f;
uniform coefficients:vec4f;
uniform shift:vec4f;
fn resolveMe(pixel:vec2i)->vec4f{
 let dims=vec2i(textureDimensions(meFrame));
 let uv=(vec2f(pixel)+.5)/vec2f(dims);
 let rgb=textureLoad(meFrame,pixel,0).rgb;
 let metres=textureLoad(meDepth,pixel,0).r;
 let sampleMe=vec4f(rgb,metres);
 let coeff=uniforms.coefficients;
 if(metres>2.05||metres<=0.||coeff.z<.5){return sampleMe;}
 let z=coeff.y/metres-coeff.x;
 let clip=uniforms.toPrevious*vec4f(uv*2.-1.,z,1.);
 if(clip.w<=0.){return sampleMe;}
 let prev=clip.xy/clip.w*.5+.5+uniforms.shift.zw;
 if(any(abs(prev-.5)>vec2f(.499))){return sampleMe;}
 let h=textureSampleLevel(meHistory,meHistorySampler,prev,0.);
 if(abs(h.a-clip.w*metres)>.0025+.006*metres){return sampleMe;}
 let a=textureLoad(meFrame,min(pixel+vec2i(1,0),dims-1),0).rgb;
 let b=textureLoad(meFrame,max(pixel-vec2i(1,0),vec2i(0)),0).rgb;
 let c=textureLoad(meFrame,min(pixel+vec2i(0,1),dims-1),0).rgb;
 let d=textureLoad(meFrame,max(pixel-vec2i(0,1),vec2i(0)),0).rgb;
 let lo=min(rgb,min(min(a,b),min(c,d)));
 let hi=max(rgb,max(max(a,b),max(c,d)));
 let stable=clamp(h.rgb,lo,hi);
 let change=length(rgb-stable)/(.065+length(hi));
 let travel=length((prev-uv)*vec2f(dims));
 let keep=mix(.68,.10,smoothstep(.07,.43,change))*(1.-smoothstep(3.,20.,travel));
 let detail=rgb-.25*(a+b+c+d);
 return vec4f(mix(clamp(rgb+.40*detail,lo,hi),stable,keep),metres);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 fragmentOutputs.color=resolveMe(vec2i(fragmentInputs.position.xy));
}`;

const presentWGSL=`
var resolved:texture_2d<f32>;
uniform coefficients:vec4f;
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let hit=textureLoad(resolved,vec2i(fragmentInputs.position.xy),0);
 let coeff=uniforms.coefficients;
 let z=coeff.y/max(.001,hit.a)-coeff.x;
 fragmentOutputs.fragDepth=select(0.,saturate(.5-.5*z),hit.a>0.);
 fragmentOutputs.color=vec4f(hit.rgb,1.);
}`;

export function createMeTemporal(scene,state,anchor){
 const engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 const covered=new WeakSet(),panes=[],draws=[],behind=[],world=[];
 const foreground=new Set();
 const front=0x20000000,hidden=0x10000000;
 const size={width:1,height:1};
 const make=(name,vertexSource,fragmentSource,uniforms=[])=>{
  const material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource},{
   shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],uniforms
  });
  material.backFaceCulling=false;
  return material;
 };
 function screen(name,code){
  const mesh=CreatePlane(name,{size:2},scene);
  mesh.isPickable=false;
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.layerMask=0x10000000;
  mesh.material=make(name,fullscreen,code);
  return mesh;
 }
 // Match the original single-sample scenery pass. Only the foreground
 // geometry needs four coverage samples. Drawing the background at reverse
 // depth zero preserves subpixel silhouettes on the frame and panel.
 const backdrop=screen('Me scenery background',`
 var scenery:texture_2d<f32>;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs {
  fragmentOutputs.color=textureLoad(scenery,vec2i(fragmentInputs.position.xy),0);
 }`);
 backdrop.material.disableDepthWrite=true;
 const filter=screen('Me temporal resolve',cockpitResolveWGSL);
 const present=screen('Me transmission background',presentWGSL);
 const distance=make('Me eye depth',depthVertex,depthFragment,['worldViewProjection']);
 const target=(name,depth,samples=1)=>{
  const t=new RenderTargetTexture(name,{...size},scene,{type:Constants.TEXTURETYPE_HALF_FLOAT,
   generateMipMaps:false,generateDepthBuffer:depth,samples,doNotChangeAspectRatio:true});
  t.wrapU=t.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  t.clearColor=new Color4(0,0,0,0);
  t.renderParticles=false;
  return t;
 };
 const scenery=target('Me landscape and clouds',true);
 backdrop.material.setTexture('scenery',scenery);
 const frame=target('Me opaque and instrument colour',true,4);
 frame.onBeforeBindObservable.add(()=>{state.inFrame=true;});
 frame.onAfterUnbindObservable.add(()=>{state.inFrame=false;});
 const depth=target('Me cockpit depth',true);
 const history=[0,1].map(i=>target('Me cockpit history '+i,false));
 for(const t of history)t.renderList=[filter];
 state.transmission=history[0];
 const temporalEnabled=new URLSearchParams(globalThis.location?.search).get('metaa')!=='0';
 const previous=new Matrix4(),current=new Matrix4(),transform=new Matrix4(),projection=new Matrix4();
 const toPrevious=Matrix.Identity(),coeff=new Vector4();
 let phase=0,valid=false,index=0,prevX=0,prevY=0,mask,output;
 function begin(camera){
  panes.length=0;draws.length=0;foreground.clear();
  const w=engine.getRenderWidth(true),h=engine.getRenderHeight(true);
  if(state.visible&&(scenery.getRenderWidth()!==w||scenery.getRenderHeight()!==h))scenery.resize({width:w,height:h});
  if(!state.enabled){
   valid=false;phase=0;
   state.jitter.set(0,0,0,0);
   canvas.dataset.meTemporal='off';
   return;
  }
  if(size.width!==w||size.height!==h){
   size.width=w;size.height=h;valid=false;
   for(const t of [frame,depth,...history])t.resize({...size});
  }
  const [x,y]=temporalEnabled?offsets[phase++%4]:[0,0];
  state.jitter.set(x/w,y/h,.5*(prevX-x/w),.5*(prevY-y/h));
  prevX=x/w;prevY=y/h;
  projection.copy(camera.projectionMatrix);
  const p=projection.elements;
  p[8]+=prevX;p[9]+=prevY;
  current.multiplyMatrices(camera.matrixWorldInverse,anchor.matrixWorld).premultiply(projection);
  transform.copy(current).invert().premultiply(previous);
  Matrix.FromArrayToRef(transform.elements,0,toPrevious);
  previous.copy(current);
  coeff.set(p[10],p[14],valid?1:0,0);
  distance.setVector4('shift',state.jitter);
  output=history[index];
  filter.material.setMatrix('toPrevious',toPrevious).setVector4('coefficients',coeff)
   .setVector4('shift',state.jitter).setTexture('meHistory',history[1-index])
   .setTexture('meFrame',frame).setTexture('meDepth',depth);
  present.material.setTexture('resolved',output).setVector4('coefficients',coeff);
  state.transmission=output;
  index=1-index;
 }
 function add(mesh,part){
  if(!state.visible||!(mesh.layerMask&scene.activeCamera.layerMask)||!state.foreground.has(part))return;
  foreground.add(mesh);
  if(!state.enabled)return;
  if(part.material?.userData?.meComposite)panes.push(mesh);
  if(!state.airframe.has(part))return;
  draws.push(mesh);
  if(!covered.has(mesh)){
   depth.setMaterialForRendering(mesh,distance);
   covered.add(mesh);
  }
 }
 function prepare(){
  if(!state.visible)return;
  mask=scene.activeCamera.layerMask;
  world.length=0;
  for(const mesh of scene.meshes){
   if(mesh.isVisible&&(mesh.layerMask&mask)&&!foreground.has(mesh))world.push(mesh);
  }
  scenery.renderList=world.slice();
  scene.customRenderTargets.push(scenery);
  scene.activeCamera.layerMask=front;
  if(!state.enabled){
   backdrop.layerMask=front;
   for(const mesh of foreground)mesh.layerMask|=front;
   return;
  }
  behind.length=0;
  behind.push(backdrop);
  for(const mesh of foreground)if(!panes.includes(mesh))behind.push(mesh);
  for(const mesh of panes)mesh.layerMask|=front;
  present.layerMask=front;
  frame.renderList=behind.slice();
  depth.renderList=draws.slice();
  scene.customRenderTargets.push(frame,depth,output);
  valid=temporalEnabled&&filter.material.isReady(filter)&&present.material.isReady(present);
  canvas.dataset.meTemporal=temporalEnabled?(coeff.z?'reproject':'reset'):'off';
 }
 function end(){
  if(!state.visible)return;
  scene.activeCamera.layerMask=mask;
  scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(scenery),state.enabled?4:1);
  present.layerMask=backdrop.layerMask=hidden;
  for(const mesh of state.enabled?panes:foreground)mesh.layerMask&=~front;
 }
 return {begin,prepare,add,end,dispose(){
  for(const mesh of [filter,present,backdrop]){mesh.material.dispose();mesh.dispose();}
  for(const t of [scenery,frame,depth,...history])t.dispose();
  distance.dispose();
 }};
}
