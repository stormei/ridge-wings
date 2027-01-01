import {sceneryOrder} from './forest-order.js';
import {clipReprojectedWGSL} from './reprojection.js';
import {trackMePass} from './me-resources.js';
import {airframeMask} from './as33-lighting.js';
import {createSceneryResolve,scenerySampleWGSL} from './scenery-resolve.js';
import {FlightCamera} from './camera.js';
import {createDepthList,createColourList,updatePassList} from './as33-depth.js';
import {gripFlexWGSL} from './as33-pilot.js';
import {contactControls,contactWGSL} from './as33-contact.js';
import {cockpitTemporal} from '../../../aircraft/as33-me/master-temporal.js';
import {Matrix,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';

const fullscreen=`
attribute position:vec3f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 vertexOutputs.position=vec4f(vertexInputs.position.xy,0.,1.);
}`;

// Render the aircraft's eye depth. This keeps multisampling on
// the colour buffer without depending on a multisampled depth resolve.
const depthVertex=`
attribute position:vec3f;
uniform worldViewProjection:mat4x4f;
uniform shift:vec4f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 let p=uniforms.worldViewProjection*vec4f(vertexInputs.position,1.);
 vertexOutputs.position=p-vec4f(uniforms.shift.xy*p.w,0.,0.);
}`;
const depthFragment=contact=>`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 fragmentOutputs.color=vec4f(${contact?'-':''}1./fragmentInputs.position.w,0.,0.,1.);
}`;

// Port of aircraft/as33-me/master-temporal.js. History alpha carries eye
// depth. Sky and scenery are copied exactly, even on head movement.
export const cockpitResolveWGSL=clipReprojectedWGSL+`
var meFrame:texture_2d<f32>;
${scenerySampleWGSL}
// The multisample resolve already weighted the aircraft colour by
// coverage. Fill only the remaining samples with the single-sample world.
fn mePixel(p:vec2i,gain:f32)->vec3f{
 let c=textureLoad(meFrame,p,0);
 // Protect bright reflections. Apply contact only to aircraft coverage,
 // before filling the remaining samples from the landscape.
 let peak=max(c.r,max(c.g,c.b));
 let rgb=c.rgb*mix(gain,1.,smoothstep(.35,1.5,peak));
 if(c.a>=1.){return rgb;}
 let dims=textureDimensions(meFrame);
 let uv=(vec2f(p)+.5)/vec2f(dims);
 return rgb+sceneryPixel(p,uv)*(1.-c.a);
}
var meDepth:texture_2d<f32>;
${contactWGSL}
var meHistory:texture_2d<f32>;
var meHistorySampler:sampler;
uniform toPrevious:mat4x4f;
uniform coefficients:vec4f;
uniform shift:vec4f;
fn resolveMe(pixel:vec2i)->vec4f{
 let dims=vec2i(textureDimensions(meFrame));
 let uv=(vec2f(pixel)+.5)/vec2f(dims);
 let depth=textureLoad(meDepth,pixel,0).r;
 let metres=contactMetres(depth);
 // The current sample and its history clamp must agree on contact.
 let gain=meContactLight(pixel,depth,dims);
 let rgb=mePixel(pixel,gain);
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
 let a=mePixel(min(pixel+vec2i(1,0),dims-1),gain);
 let b=mePixel(max(pixel-vec2i(1,0),vec2i(0)),gain);
 let c=mePixel(min(pixel+vec2i(0,1),dims-1),gain);
 let d=mePixel(max(pixel-vec2i(0,1),vec2i(0)),gain);
 let lo=min(rgb,min(min(a,b),min(c,d)));
 let hi=max(rgb,max(max(a,b),max(c,d)));
 // Permit a small luminance spread for alternating contact rays.
 // Reprojection and the depth test above reject newly visible pixels.
 // Clamp more tightly at moving depth discontinuities to avoid
 // dragging a fingertip silhouette across the trouser fabric.
 let edge=abs(h.a-clip.w*metres)/(.0025+.006*metres);
 let contactSlack=rgb*min(.073,(1.-gain)*.55)*(1.-smoothstep(.25,.85,edge));
 let stable=clipReprojected(rgb,h.rgb,lo-contactSlack,hi+contactSlack);
 // The jitter displaces geometry by -shift/2 in texture space. Undo
 // that displacement with the centred gradient of the existing taps.
 // Keep the four samples but stop following them around a stationary dial.
 let phase=uniforms.shift.xy*vec2f(dims)*.25;
 let centered=rgb+(b-a)*phase.x+(d-c)*phase.y;
 // High-contrast static edges tolerate a larger sample difference.
 // Reject real changes outside the neighbourhood, e.g. a new LCD digit.
 let contrast=length(hi-lo);
 let change=length(centered-h.rgb)/(.065+length(hi)+1.5*contrast);
 let travel=length((prev-uv)*vec2f(dims));
 let keep=mix(.85,.10,smoothstep(.07,.32,change))*(1.-.76*smoothstep(.38,.98,edge))*(1.-smoothstep(.5,5.,travel));
 let detail=rgb-.25*(a+b+c+d);
 return vec4f(mix(clamp(centered+.40*detail,lo,hi),stable,keep),metres);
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

// Finish only a completed landscape target. No readback or fence. The
// cockpit already flushes at the start of its own aircraft target.
export function exteriorSubmission(engine,scenery,state,canvas,foreground){
 if(!engine.isWebGPU||typeof engine.flushFramebuffer!=='function')return;
 const stats={submissions:0};
 canvas.exteriorQueue=stats;
 const observer=scenery.onAfterUnbindObservable.add(()=>{
  if(!state.visible||state.enabled||!foreground.size)return;
  engine.flushFramebuffer();
  stats.submissions++;
 });
 return ()=>{
  scenery.onAfterUnbindObservable.remove(observer);
  if(canvas.exteriorQueue===stats)delete canvas.exteriorQueue;
 };
}

export function createMeTemporal(scene,state,anchor,aircraft){
 const engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 const covered=new WeakSet(),panes=[],draws=[],behind=[],world=[];
 const foreground=new Set();
 // All offscreen cameras have their own explicit render lists. For the
 // final aircraft composite Babylon would otherwise evaluate readiness,
 // transforms and LOD for the entire world before testing the layer mask.
 const composite={data:[],length:0};
 const compositeCandidates=()=>composite;
 let originalCandidates;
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
 // The exterior aircraft is drawn directly over this backdrop at display
 // resolution. Decode the same FSR output as the cockpit, or sample by UV
 // when the scaler is disabled or its shader is still warming up.
 const pixelSize=new Vector4();
 const backdrop=screen('Me scenery background',`
 ${scenerySampleWGSL}
 uniform pixelSize:vec4f;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs {
  let p=fragmentInputs.position.xy;
  fragmentOutputs.color=vec4f(sceneryPixel(vec2i(p),p*uniforms.pixelSize.xy),1.);
 }`);
 backdrop.material.disableDepthWrite=true;
 const filter=screen('Me temporal resolve',cockpitResolveWGSL);
 const present=screen('Me transmission background',presentWGSL);
 const distance=make('Me eye depth',depthVertex,depthFragment(false),['worldViewProjection']);
 const controlDepth=make('Me control depth',depthVertex,depthFragment(true),['worldViewProjection']);
 const controls=contactControls(anchor),controlDraws=[];
 const controlList=createDepthList(scene,state.rigid,controlDepth);
 // The pilot stays in rest space on the CPU. Reproject moving sleeves
 // and shoes using the same control palette as the colour pass.
 const colour=createColourList(scene,state.rigid,aircraft);
 const rigid=createDepthList(scene,state.rigid,distance,aircraft);
 const pilotMatrices=[Matrix.Identity(),Matrix.Identity(),Matrix.Identity()];
 const jointNames=['pfGrip','pfLeft','pfRight'];
 const pilotDepth=new ShaderMaterial('Me pilot depth',scene,{
  vertexSource:`
   attribute position:vec3f;
   attribute pfControl:vec2f;
   attribute pfFlex:vec3f;
   attribute pfSurface:vec4f;
   varying contactScale:f32;
   ${gripFlexWGSL}
   uniform worldViewProjection:mat4x4f;
   uniform shift:vec4f;
   uniform pfGrip:mat4x4f;
   uniform pfLeft:mat4x4f;
   uniform pfRight:mat4x4f;
   @vertex fn main(input:VertexInputs)->FragmentInputs {
    var v=vec4f(vertexInputs.position,1.);
    let c=vertexInputs.pfControl;
    // No triangle spans two finishes. Reserve a separate depth range for
    // skin and nails while keeping a single R16F eye-depth attachment.
    let finish=i32(round(vertexInputs.pfSurface.y*16.));
    vertexOutputs.contactScale=select(1.,1024.,finish==0||finish==10);
    if(c.x>.5){
     var bone=uniforms.pfGrip;
     if(c.x>2.5){bone=uniforms.pfRight;}
     else if(c.x>1.5){bone=uniforms.pfLeft;}
     let rest=v+vec4f(meGripDelta(vertexInputs.pfFlex,uniforms.pfGrip),0.);
     v=mix(v,bone*rest,c.y);
    }
    let p=uniforms.worldViewProjection*v;
    vertexOutputs.position=p-vec4f(uniforms.shift.xy*p.w,0.,0.);
   }`,fragmentSource:`varying contactScale:f32;
   @fragment fn main(input:FragmentInputs)->FragmentOutputs {
    fragmentOutputs.color=vec4f(-fragmentInputs.contactScale/fragmentInputs.position.w,0.,0.,1.);
   }`
 },{shaderLanguage:ShaderLanguage.WGSL,attributes:['position','pfControl','pfFlex','pfSurface'],
    uniforms:['worldViewProjection','shift',...jointNames]});
 const pilotDraws=[];
 const target=(name,depth,samples=1,format=Constants.TEXTUREFORMAT_RGBA)=>{
  const t=new RenderTargetTexture(name,{...size},scene,{type:Constants.TEXTURETYPE_HALF_FLOAT,
   format,generateMipMaps:false,generateDepthBuffer:depth,samples,doNotChangeAspectRatio:true});
  t.wrapU=t.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  t.clearColor=new Color4(0,0,0,0);
  t.renderParticles=false;
  return t;
 };
 const scenery=target('Me landscape and clouds',true);
 const releaseSubmission=new URLSearchParams(globalThis.location?.search).get('exteriorQueue')==='1'
  ?exteriorSubmission(engine,scenery,state,canvas,foreground):null;
 const landscape=createSceneryResolve(scene,scenery,screen,target);
 const extra=landscape?.passes??[];
 const worldCamera=new FlightCamera(scene);
 worldCamera.name='Me landscape camera';
 backdrop.material.setTexture('textureSampler',scenery).setVector4('con',new Vector4());
 const frame=target('Me opaque and instrument colour',true,4);
 state.scenery=scenery;
 state.frame=frame;
 // Reject only pixels covered by all four aircraft samples. A glass
 // edge, gap or partially covered pixel still needs the landscape.
 const worldSize=new Vector4();
 const cover=screen('Me opaque coverage',`
 var cockpit:texture_2d<f32>;
 var cockpitSampler:sampler;
 fn opaqueQuad(boundary:vec2i,dims:vec2f)->bool{
  // A gather at an integer texel boundary reads the four unfiltered
  // alpha values around it. Clamp-to-edge repeats the border texels.
  let a=textureGather(3,cockpit,cockpitSampler,vec2f(boundary)/dims);
  return all(a>=vec4f(1.));
 }
 uniform worldSize:vec4f;
 fn covered(p:vec2f)->bool {
  let dims=vec2f(textureDimensions(cockpit));
  let scale=dims/uniforms.worldSize.xy;
  if(textureLoad(cockpit,vec2i(p*scale),0).a<1.){return false;}
  // Reserve the whole reconstruction footprint at the canopy rim.
  // Skipping even one exposed texel leaks clear colour into the filter.
  let radius=uniforms.worldSize.z;
  if(radius==1.&&all(scale==vec2f(1.))){return true;}
  let lo=max(vec2i(ceil((p-radius)*scale-.5)),vec2i(0));
  let hi=min(vec2i(floor((p+radius)*scale-.5)),vec2i(dims)-1);
  // At common Retina scales four quads cover the entire footprint,
  // overlapping on odd widths. Keep the general path for other sizes.
  let span=hi-lo;
  if(all(span>=vec2i(1))&&all(span<=vec2i(3))){
   let a=lo+1;
   return opaqueQuad(a,dims)&&opaqueQuad(vec2i(hi.x,a.y),dims)&&
          opaqueQuad(vec2i(a.x,hi.y),dims)&&opaqueQuad(hi,dims);
  }
  for(var y=lo.y;y<=hi.y;y+=2){
   for(var x=lo.x;x<=hi.x;x+=2){
    if(!opaqueQuad(vec2i(x,y)+1,dims)){return false;}
   }
  }
  return true;
 }
 @fragment fn main(input:FragmentInputs)->FragmentOutputs {
  fragmentOutputs.fragDepth=select(0.,1.,covered(fragmentInputs.position.xy));
  fragmentOutputs.color=vec4f(0.);
 }`);
 cover.material.setTexture('cockpit',frame);
 filter.material.setTexture('textureSampler',scenery).setVector4('con',new Vector4());
 // A render list alone does not override Babylon's material sort.
 // Keep the pilot in front of the seat and footwell in submission order.
 frame.setRenderingOrder(0,(a,b)=>{
  const x=a.getMesh(),y=b.getMesh();
  const pilotOrder=Number(pilotDraws.includes(y))-Number(pilotDraws.includes(x));
  return pilotOrder||x.material.uniqueId-y.material.uniqueId;
 });
 // Draw the sky at reverse depth zero after solid terrain.
 const sky=scene.meshes.find(m=>m.name==='Flight atmosphere');
 scenery.setRenderingOrder(0,sceneryOrder(sky,cover));
 // Submit shadows, clouds and captures while the CPU prepares the cockpit.
 frame.onBeforeBindObservable.add(()=>engine.flushFramebuffer());
 frame.onBeforeBindObservable.add(()=>{state.inFrame=true;});
 frame.onAfterUnbindObservable.add(()=>{state.inFrame=false;});
 // The temporal resolve reads only linear eye distance. R16F retains
 // the exact red-channel precision of the previous RGBA16F attachment.
 const depth=target('Me cockpit depth',true,1,Constants.TEXTUREFORMAT_RED);
 scene.flightGraph?.registerEyeDepth(depth,scenery);
 const history=[0,1].map(i=>target('Me cockpit history '+i,false));
 for(const t of history)t.renderList=[filter];
 state.transmission=history[0];
 const temporalEnabled=new URLSearchParams(globalThis.location?.search).get('metaa')!=='0';
 const motion=cockpitTemporal();
 const coeff=new Vector4(),contact=new Vector4();
 let index=0,mask,output;
 function begin(camera){
  panes.length=0;draws.length=0;pilotDraws.length=0;controlDraws.length=0;foreground.clear();
  scenery.activeCamera=state.visible&&(state.enabled||camera.userData.landscapeOnly||landscape)?worldCamera:null;
  if(scenery.activeCamera)worldCamera.syncView(camera);
  const w=engine.getRenderWidth(true),h=engine.getRenderHeight(true);
  const {width,height}=scene.flightScenery??{width:w,height:h};
  if(state.visible&&(scenery.getRenderWidth()!==width||scenery.getRenderHeight()!==height)){
   scenery.resize({width,height});
   motion.valid=false;
  }
  if(!state.visible)landscape?.reset();
  const sharpened=state.visible&&landscape?.begin(camera,worldCamera,width,height,w,h,
   state.enabled?filter.material:backdrop.material);
  cover.material.setVector4('worldSize',worldSize.set(width,height,sharpened?3:landscape?2:1,0));
  canvas.dataset.meResolution=state.visible?w+'x'+h+' / '+width+'x'+height:'off';
  if(!state.enabled){
   backdrop.material.setVector4('pixelSize',pixelSize.set(1/w,1/h,0,0));
   motion.reset();
   state.jitter.set(0,0,0,0);
   canvas.dataset.meTemporal='off';
   return;
  }
  if(size.width!==w||size.height!==h){
   size.width=w;size.height=h;
   for(const t of [frame,depth,...history])t.resize({...size});
  }
  const toPrevious=motion.advance(camera,anchor,w,h,state.jitter,temporalEnabled);
  const p=motion.projection.m;
  coeff.set(p[10],p[14],motion.valid?1:0,0);
  if(state.panelLighting){
   contact.set(p[0]*w*.5,p[5]*h*.5,(1.-p[8])*w*.5,(1.-p[9])*h*.5);
  }else contact.set(0,0,0,0);
  distance.setVector4('shift',state.jitter);
  controlDepth.setVector4('shift',state.jitter);
  output=history[index];
  filter.material.setMatrix('toPrevious',toPrevious).setVector4('coefficients',coeff).setVector4('meContact',contact)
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
  const pilot=!!part.geometry?.attributes.pfControl;
  const control=controls.has(part);
  if(pilot){
   if(!pilotDraws.length){
    pilotDepth.setVector4('shift',state.jitter);
    for(let i=0;i<3;i++){
     Matrix.FromArrayToRef(part.skeleton.bones[i+1].matrixWorld.elements,0,pilotMatrices[i]);
     pilotDepth.setMatrix(jointNames[i],pilotMatrices[i]);
    }
   }
   pilotDraws.push(mesh);
  }else if(control)controlDraws.push(mesh);
  else draws.push(mesh);
  if(!covered.has(mesh)){
   if(state.optimized)trackMePass(mesh,depth);
   depth.setMaterialForRendering(mesh,pilot?pilotDepth:control?controlDepth:distance);
   covered.add(mesh);
  }
 }
 function queuePasses(){
  const graph=scene.flightGraph;
  if(!graph){
   if(state.enabled)scene.customRenderTargets.push(frame,depth,scenery,...extra,output);
   else scene.customRenderTargets.push(scenery,...extra);
   return;
  }
  if(state.enabled){
   graph.enqueue(frame,'aircraft');
   graph.enqueue(depth,'eyeDepth');
  }
  graph.enqueue(scenery,'landscape');
  for(const t of extra)graph.enqueue(t,'resolve');
  if(state.enabled)graph.enqueue(output,'composite');
 }
 function prepare(){
  if(!state.visible)return;
  mask=scene.activeCamera.layerMask;
  world.length=0;
  composite.data.length=0;
  if(state.enabled){
   for(const mesh of panes)mesh.layerMask|=front;
   present.layerMask=front;
  }
  for(const mesh of scene.meshes){
   if(mesh.isVisible&&(mesh.layerMask&mask)&&!foreground.has(mesh))world.push(mesh);
   if(state.enabled&&(mesh.layerMask&front))composite.data.push(mesh);
  }

  scene.activeCamera.layerMask=front;
  originalCandidates=scene.getActiveMeshCandidates;
  scene.getActiveMeshCandidates=compositeCandidates;
  if(!state.enabled){
   updatePassList(scenery,world);
   queuePasses();
   backdrop.layerMask=front;
   // The candidate list already isolates the exterior. Reuse the aircraft
   // lighting layer for both individual parts and packed colour draws.
   // Rewriting every mesh mask dirties Babylon's light defines twice per frame.
   scene.activeCamera.layerMask=front|airframeMask;
   // Use the same exact-pose, same-material grouping as the cockpit.
   // The two cameras are mutually exclusive, so their colour buffers can
   // be shared. Glass, animated parts and wing flex keep individual draws.
   behind.length=0;
   for(const mesh of foreground)behind.push(mesh);
   composite.data.push(backdrop);
   for(const mesh of colour.collect(behind)){
    if(!(mesh.layerMask&airframeMask))mesh.layerMask|=front;
    composite.data.push(mesh);
   }
   composite.length=composite.data.length;
   return;
  }
  behind.length=0;
  // Draw opaque limbs first to reject covered seat and footwell pixels.
  behind.push(...pilotDraws);
  for(const mesh of foreground)if(!panes.includes(mesh)&&!pilotDraws.includes(mesh))behind.push(mesh);
  composite.length=composite.data.length;
  updatePassList(frame,colour.collect(behind));
  updatePassList(depth,pilotDraws,controlList.collect(controlDraws),rigid.collect(draws));
  updatePassList(scenery,[cover],world);
  queuePasses();
  motion.valid=temporalEnabled&&filter.material.isReady(filter)&&present.material.isReady(present);
  canvas.dataset.meTemporal=temporalEnabled?(coeff.z?'reproject':'reset'):'off';
 }
 function end(){
  if(!state.visible)return;
  if(originalCandidates){
   scene.getActiveMeshCandidates=originalCandidates;
   originalCandidates=null;
  }
  scene.activeCamera.layerMask=mask;
  if(!scene.flightGraph){
   const i=scene.customRenderTargets.indexOf(state.enabled?frame:scenery);
   if(i>=0)scene.customRenderTargets.splice(i,(state.enabled?4:1)+extra.length);
  }
  present.layerMask=backdrop.layerMask=hidden;
  for(const mesh of state.enabled?panes:composite.data)if(mesh.layerMask&front)mesh.layerMask&=~front;
 }
 return {begin,prepare,add,end,get landscapeCamera(){return scenery.activeCamera;},dispose(){
  releaseSubmission?.();
  for(const mesh of [filter,present,backdrop,cover]){mesh.material.dispose();mesh.dispose();}
  for(const t of [scenery,frame,depth,...history])t.dispose();
  landscape?.dispose();
  worldCamera.dispose();colour.dispose();rigid.dispose();distance.dispose();pilotDepth.dispose();
  controlList.dispose();controlDepth.dispose();
 }};
}
