import '@babylonjs/core/Engines/WebGPU/Extensions/engine.renderTargetTexture.js';
import {Matrix,Quaternion,Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {fsr1UpscalePixelShaderWGSL} from '@babylonjs/core/ShadersWGSL/fsr1Upscale.fragment.js';
import {fsr1SharpenPixelShaderWGSL} from '@babylonjs/core/ShadersWGSL/fsr1Sharpen.fragment.js';
import {Reprojection,clipReprojectedWGSL} from './reprojection.js';
import {screenOcclusionWGSL} from './screen-occlusion.js';
import {atmosphereTier} from './atmosphere-profile.js';

// Independent of the aircraft's sampling phase. Coordinates are fractions
// of one landscape pixel. The mean of a complete cycle is the pixel centre.
export const sceneryOffsets=[[-.375,.125],[.125,.375],[.375,-.125],[-.125,-.375]];

// Static-world velocity from the depth attachment, with the inverse and
// previous projection combined in double precision before the GPU upload.
// Reverse depth zero is the sky. Clouds already have a separate history.
// The cockpit coverage mask writes one and must never enter world history.
const hdr=`
fn landscapeLinear(v:vec3f)->vec3f {
 let encoded=clamp(v,vec3f(0.),vec3f(.9995));
 let linear=encoded*encoded;
 return linear/(1.-linear);
}
`;

// Only a sky/solid transition needs fractional coverage. A neighbour in
// the opposite diagonal complements the hardware's 2x2 derivative quad
// when a long ridge happens to run along a quad boundary. Check the cross
// before touching any colours, so a diagonal near miss cannot blur a slope.
const silhouette=`
fn resolveSilhouette(p:vec2i,z:f32,metres:f32,rgb:vec3f,quadEdge:bool)->vec3f {
 let endPixel=vec2i(textureDimensions(landscapeDepth))-1;
 let outside=clamp(p+(p%vec2i(2))*2-1,vec2i(0),endPixel);
 if(quadEdge || ((textureLoad(landscapeDepth,outside,0)==0.)!=(z==0.))){
  let a=min(p+vec2i(1,0),endPixel);
  let b=max(p-vec2i(1,0),vec2i(0));
  let c=min(p+vec2i(0,1),endPixel);
  let d=max(p-vec2i(0,1),vec2i(0));
  let depths=vec4f(textureLoad(landscapeDepth,a,0),textureLoad(landscapeDepth,b,0),
                   textureLoad(landscapeDepth,c,0),textureLoad(landscapeDepth,d,0));
  let opposite=(depths==vec4f(0.))!=vec4<bool>(z==0.);
  if(any(opposite) && all(depths<vec4f(1.))){
   // Resolve a mixed pixel from this frame only. Never reproject cloud
   // colour as terrain or sharpen an already antialiased horizon again.
   var sum=vec3f(0.);
   if(opposite.x){sum+=sampleWorld(a);}
   if(opposite.y){sum+=sampleWorld(b);}
   if(opposite.z){sum+=sampleWorld(c);}
   if(opposite.w){sum+=sampleWorld(d);}
   let taps=dot(select(vec4f(0.),vec4f(1.),opposite),vec4f(1.));
   return mix(rgb,sum/taps,min(.42,.16*taps));
  }
 }
 return accumulateWorld(p,z,metres,rgb);
}`;
// History alpha stores linear eye distance. Filtering it before the depth
// test can create a false match between a near tree and a distant slope.
// Keep the normal bilinear fetch for a coherent footprint. For a mixed
// footprint reconstruct only supported taps and return their coverage.
export const supportedHistoryWGSL=`
fn supportedHistory(prev:vec2f,expected:f32,dims:vec2i)->vec4f {
 let depths=textureGather(3,lastLandscape,lastLandscapeSampler,prev);
 let valid=(depths>vec4f(0.)) & (abs(depths-expected)<=vec4f(.35+.035*expected));
 if(all(valid)){
  return vec4f(textureSampleLevel(lastLandscape,lastLandscapeSampler,prev,0.).rgb,1.);
 }
 if(!any(valid)){return vec4f(0.);}
 let grid=prev*vec2f(dims)-.5;
 let f=fract(grid);
 // Gather order is bottom left, bottom right, top right, top left.
 let weights=vec4f(1.-f.x,f.x,f.x,1.-f.x)*vec4f(f.y,f.y,1.-f.y,1.-f.y);
 let w=select(vec4f(0.),weights,valid);
 let coverage=dot(w,vec4f(1.));
 if(coverage<.125){return vec4f(0.);}
 let lo=max(vec2i(floor(grid)),vec2i(0));
 let hi=min(vec2i(floor(grid))+1,dims-1);
 let sum=textureLoad(lastLandscape,vec2i(lo.x,hi.y),0).rgb*w.x+
         textureLoad(lastLandscape,hi,0).rgb*w.y+
         textureLoad(lastLandscape,vec2i(hi.x,lo.y),0).rgb*w.z+
         textureLoad(lastLandscape,lo,0).rgb*w.w;
 return vec4f(sum/coverage,coverage);
}`;
export function sceneryResolveShader(cinematic){
 return hdr+clipReprojectedWGSL+`
var landscape: texture_2d<f32>;
var landscapeDepth: texture_depth_2d;
var lastLandscape: texture_2d<f32>;
var lastLandscapeSampler: sampler;
uniform reprojection: mat4x4f;
uniform rangeParams: vec4f;
uniform contactParams: vec4f;
${screenOcclusionWGSL('textureLoad(landscapeDepth,coord,0)','textureLoad(landscape,coord,0).rgb')}
${supportedHistoryWGSL}
fn sampleWorld(p:vec2i)->vec3f {
 return max(textureLoad(landscape,p,0).rgb,vec3f(0.));
}
fn accumulateWorld(p:vec2i,z:f32,metres:f32,rgb:vec3f)->vec3f {
 if(uniforms.rangeParams.z<.5 || metres<=0.){return rgb;}
 let dims=vec2i(textureDimensions(landscape));
 let uv=(vec2f(p)+.5)/vec2f(dims);
 let clip=uniforms.reprojection*vec4f(uv*2.-1.,z,1.);
 if(clip.w<=0.){return rgb;}
 let prev=clip.xy/clip.w*.5+.5;
 if(any(abs(prev-.5)>=vec2f(.5))){return rgb;}
 let h=supportedHistory(prev,metres*clip.w,dims);
 if(h.a<=0.){return rgb;}
 let a=sampleWorld(min(p+vec2i(1,0),dims-1));
 let b=sampleWorld(max(p-vec2i(1,0),vec2i(0)));
 let c=sampleWorld(min(p+vec2i(0,1),dims-1));
 let d=sampleWorld(max(p-vec2i(0,1),vec2i(0)));
 let lo=min(rgb,min(min(a,b),min(c,d)));
 let hi=max(rgb,max(max(a,b),max(c,d)));
 let old=clipReprojected(rgb,select(h.rgb,landscapeLinear(h.rgb),uniforms.rangeParams.w>.5),lo,hi);
 let speed=length((prev-uv)*vec2f(dims));
 let change=length(rgb-old)/(.035+length(hi)+length(hi-lo));
${cinematic?` // Avoid repeatedly blurring a moving ridge with bilinear history.
 // Restore a small amount of local contrast using the four taps already
 // available. Limit the residual before blending so it cannot accumulate
 // beyond the current neighbourhood or produce rings on a silhouette.
 let motion=smoothstep(.4,12.,speed);
 let residual=rgb-.25*(a+b+c+d);
 // Reject smeared history on coherent fine lines. Exclude strong sky
 // edges and isolated high-contrast points from contrast restoration.
 let contrast=length(hi-lo)/(.07+length(hi));
 let line=1.-smoothstep(.23,.64,length(residual)/(.001+length(hi-lo)));
 let fine=line*smoothstep(.025,.14,contrast)*(1.-smoothstep(.42,.78,contrast));
 let keep=mix(.80,.32,motion)*(1.-smoothstep(.16,.52,change))*(1.-.38*fine);
 let bound=min(vec3f(.05),.14*rgb);
 let detail=clamp(residual*(.32+.23*fine-.16*motion),-bound,bound);
 return mix(clamp(rgb+detail,lo,hi),old,keep*h.a);`:`
 let keep=mix(.82,.28,smoothstep(2.,30.,speed))*(1.-smoothstep(.25,.65,change));
 return mix(rgb,old,keep*h.a);`}
}
${cinematic?silhouette:''}
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let p=vec2i(fragmentInputs.position.xy);
 let z=textureLoad(landscapeDepth,p,0);
${cinematic?' let quadEdge=fwidth(select(0.,1.,z==0.))>0.;':''}
 let u=uniforms.rangeParams;
 if(z>=1.){
  fragmentOutputs.color=vec4f(0.,0.,0.,-1.);
 }else{
  let metres=select(0.,min(65000.,u.y/max(z+u.x,1e-10)),z>0.);
  // Modulate only the current linear sample. Re-darkening reprojected
  // history would build up a black outline when the aircraft stops.
  let occlusion=screenOcclusion(p,z,vec2i(textureDimensions(landscapeDepth)),uniforms.contactParams);
  let current=contactLighting(sampleWorld(p),occlusion);
  let colour=${cinematic?'resolveSilhouette(p,z,metres,current,quadEdge)':'accumulateWorld(p,z,metres,current)'};
  fragmentOutputs.color=vec4f(select(colour,sqrt(colour/(1.+colour)),u.w>.5),metres);
 }
}`;

}
export const sceneryResolveWGSL=sceneryResolveShader(atmosphereTier===3);

// FSR expects bounded perceptual colour. Normally encode once per landscape
// pixel at the end of TAA, instead of once per EASU tap. Covered pixels
// inside the cockpit have a negative history depth and need no upscale.
export const easu=fsr1UpscalePixelShaderWGSL.shader.split('@fragment')[0]+`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let ip=vec2u(fragmentInputs.position.xy);
 let src=vec2i(fragmentInputs.position.xy*uniforms.con0.xy);
 if(textureLoad(textureSampler,src,0).a<0.){
  fragmentOutputs.color=vec4f(0.);
 }else{
  var pix:vec3f;
  FsrEasuF(&pix,ip,uniforms.con0,uniforms.con1,uniforms.con2,uniforms.con3);
  fragmentOutputs.color=vec4f(pix,1.);
 }
}`;
// Standalone diagnostic mode without TAA has no intermediate target.
const directEasu=fsr1UpscalePixelShaderWGSL.shader.replace(/return textureGather\(([^;]+)\);/g,
 'let c=max(vec4f(0.),textureGather($1));return sqrt(c/(1.+c));');

// Run the original sharpening kernel only at exposed scenery pixels. This
// avoids a second native-size target and a full-screen pass behind the panel.
export const scenerySampleWGSL=hdr+fsr1SharpenPixelShaderWGSL.shader.split('@fragment')[0]+`
var textureSamplerSampler:sampler;
fn sceneryPixel(p:vec2i,uv:vec2f)->vec3f {
 if(uniforms.con.x<=0.){
  return textureSampleLevel(textureSampler,textureSamplerSampler,uv,0.).rgb;
 }
 var r:f32;var g:f32;var b:f32;
 FsrRcasF(&r,&g,&b,vec2u(p),uniforms.con);
 return landscapeLinear(vec3f(r,g,b));
}
`;

export function landscapeHistoryValid(last,camera,width,height){
 return last.width===width&&last.height===height&&last.near===camera.near&&
  last.orthographic===camera.orthographic&&last.far===camera.far&&
  Math.abs(last.fov-(camera.effectiveFov??camera.fov))<2&&
  Math.abs(last.aspect-camera.aspect)<.01&&
  Math.abs(last.shiftX-camera.projection.m[8])<.01&&Math.abs(last.shiftY-camera.projection.m[9])<.01&&Vector3.DistanceSquared(last.eye,camera.position)<10000&&
  Math.abs(Quaternion.Dot(last.rotation,camera.rotation))>.985;
}

export function createSceneryResolve(scene,scenery,screen,target){
 const engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 const params=new URLSearchParams(globalThis.location?.search);
 const temporal=engine.isWebGPU&&params.get('scenerytaa')!=='0';
 const upscale=engine.isWebGPU&&params.get('fsr')!=='0';
 if(!temporal&&!upscale)return null;
 const history=[],passes=[],meshes=[],constants=Array.from({length:4},()=>new Vector4());
 const occlusion=params.get('ssao')!=='0',contact=new Vector4();
 const range=new Vector4(),centered=Matrix.Identity();
 const motion=new Reprojection();
 const last={eye:new Vector3(),rotation:new Quaternion()};
 function layer(name,source){
  const mesh=screen(name,source);
  meshes.push(mesh);
  return mesh;
 }
 function buffer(name,mesh){
  const t=target(name,false);
  t.renderList=[mesh];
  return t;
 }
 function resize(t,width,height){
  if(t.getRenderWidth()!==width||t.getRenderHeight()!==height)t.resize({width,height});
 }
 const resolve=temporal&&layer('Landscape temporal resolve',sceneryResolveWGSL);
 if(resolve){
  resolve.material.options.samplers.push('landscapeDepth');
  resolve.material.setTexture('landscape',scenery);
  resolve.material.onBindObservable.add(mesh=>{
   mesh.subMeshes[0].effect.setDepthStencilTexture('landscapeDepth',scenery);
  });
  for(let i=0;i<2;i++)history.push(buffer('Landscape history '+i,resolve));
 }
 let zoom,scaled,index=0,phase=0;
 const sharpen=new Vector4();
 function begin(source,camera,width,height,w,h,present){
  passes.length=0;
  const jitter=camera.sceneryJitter??=new Vector2();
  jitter.set(0,0);
  let input=scenery;
  const fsr=upscale&&width<w&&height<h;
  if(temporal){
   for(const t of history)resize(t,width,height);
   const valid=landscapeHistoryValid(last,source,width,height);
   if(!valid)phase=0;
   const e=camera.elements;
   // Keep the history on the centred grid. Only jitter the world raster,
   // never mutate the physics, weather or aircraft camera projection.
   Matrix.FromArrayToRef(e,0,centered);
   const reprojection=motion.advance(source.view,centered);
   resolve.material.setMatrix('reprojection',reprojection)
    .setVector4('contactParams',contact.set(e[10],e[14],Math.abs(e[5])*height*.5,occlusion&&!source.orthographic?1:0))
    .setVector4('rangeParams',range.set(e[10],e[14],valid?1:0,0))
    .setTexture('lastLandscape',history[1-index]);
   if(resolve.material.isReady(resolve)){
    const [x,y]=sceneryOffsets[phase++%4];
    // Fine foliage repeatedly rejects history where a sample alternates
    // between leaf and background. Keep the entire depth pass aligned.
    const scale=source.userData?.sceneryJitterScale??1;
    jitter.set(2*x*scale/width,2*y*scale/height);
    e[8]+=jitter.x;e[9]+=jitter.y;
    Matrix.FromArrayToRef(e,0,camera.projection);
    last.width=width;last.height=height;last.near=source.near;last.fov=source.effectiveFov??source.fov;
    last.orthographic=source.orthographic;last.far=source.far;last.aspect=source.aspect;
    last.shiftX=source.projection.m[8];last.shiftY=source.projection.m[9];
    last.eye.copyFrom(source.position);
    last.rotation.copyFrom(source.rotation);
    input=history[index];index=1-index;
    passes.push(input);
   }else last.width=0;
   canvas.dataset.sceneryTaa=input===scenery?'pending':valid?'reproject':'reset';
  }else canvas.dataset.sceneryTaa='off';
  if(fsr&&(!temporal||input!==scenery)){
   zoom??=layer('Landscape FSR 1 EASU',temporal?easu:directEasu);
   scaled??=buffer('Landscape upscale',zoom);
   resize(scaled,w,h);
   const x=width/w,y=height/h;
   zoom.material.setTexture('textureSampler',input)
    .setVector4('con0',constants[0].set(x,y,.5*x-.5,.5*y-.5))
    .setVector4('con1',constants[1].set(1/width,1/height,1/width,-1/height))
    .setVector4('con2',constants[2].set(-1/width,2/height,1/width,2/height))
    .setVector4('con3',constants[3].set(0,4/height,0,0));
   if(zoom.material.isReady(zoom)){
    input=scaled;passes.push(input);
   }
  }
  const sharpened=fsr&&input===scaled;
  if(temporal){
   if(last.encoded!==sharpened)range.z=0;
   last.encoded=sharpened;
   range.w=sharpened?1:0;
  }
  present.setTexture('textureSampler',input).setVector4('con',sharpen.set(sharpened?.55:0,0,0,0));
  canvas.dataset.sceneryFsr=sharpened?'easu+rcas':'off';
  return sharpened;
 }
 return {passes,begin,reset(){last.width=0;passes.length=0;},dispose(){
  for(const mesh of meshes){mesh.material.dispose();mesh.dispose();}
  for(const t of history)t.dispose();
  scaled?.dispose();
 }};
}
