import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {groundStyle,GroundPart,plane} from '../scenery/airfield/ground.js';

const vertexSource=`
 attribute position:vec3f;
 attribute uv:vec2f;
 uniform worldViewProjection:mat4x4f;
 uniform world:mat4x4f;
 varying v:vec2f;
 varying p:vec2f;
 varying sideAxis:vec3f;
 varying aftAxis:vec3f;
 varying upAxis:vec3f;
 varying surfacePoint:vec3f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  vertexOutputs.position=uniforms.worldViewProjection*vec4f(input.position,1.);
  vertexOutputs.v=input.uv;
  vertexOutputs.p=input.position.xy;
  vertexOutputs.sideAxis=normalize(uniforms.world[0].xyz);
  vertexOutputs.aftAxis=normalize(uniforms.world[1].xyz);
  vertexOutputs.upAxis=normalize(uniforms.world[2].xyz);
  vertexOutputs.surfacePoint=(uniforms.world*vec4f(input.position,1.)).xyz;
 }`;

const shadowSource=`
 varying p:vec2f;
 uniform offset:vec2f;
 fn footprint(q:vec2f,halfSize:vec2f,softness:f32)->f32{
  let d=abs(q)-halfSize+4.;
  let distanceToEdge=length(max(d,vec2f(0.)))+min(max(d.x,d.y),0.)-4.;
  return 1.-smoothstep(-1.,softness,distanceToEdge);
 }
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let hull=footprint(input.p-uniforms.offset*2.,vec2f(8.5,51.),2.);
  let house=footprint(input.p-uniforms.offset*9.,vec2f(8.,32.),4.);
  let bridge=footprint(input.p-uniforms.offset*14.,vec2f(7.,14.),5.);
  let alpha=max(hull*.38,max(house*.29,bridge*.22));
  if(alpha<.005){discard;}
  fragmentOutputs.color=vec4f(.009,.027,.036,alpha);
 }`;

const wakeSource=`
 varying v:vec2f;
 varying sideAxis:vec3f;
 varying aftAxis:vec3f;
 varying upAxis:vec3f;
 varying surfacePoint:vec3f;
 uniform time:f32;
 uniform strength:f32;
 uniform span:vec2f;
 uniform sun:vec3f;
 uniform direct:vec3f;
 uniform eye:vec3f;
 fn hash(p:vec2f)->f32{
  var q=fract(p.xyx*.1031);
  q+=vec3f(dot(q,q.yzx+33.33));
  return fract((q.x+q.y)*q.z);
 }
 fn noise(p:vec2f)->f32{
  let i=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(hash(i),hash(i+vec2f(1.,0.)),f.x),mix(hash(i+vec2f(0.,1.)),hash(i+1.),f.x),f.y);
 }
 fn square(x:f32)->f32{return x*x;}
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let age=input.v.y;
  let trail=age*uniforms.span.y;
  let unit=uniforms.span.y/6.;
  let side=(input.v.x-.5)*uniforms.span.x;
  let flow=vec2f(side,trail)/unit;
  let clock=uniforms.time*.24*mix(.3,1.,uniforms.strength);
  let broad=noise(flow*vec2f(8.,3.)-vec2f(0.,clock));
  let x=side+(broad-.5)*unit*(.025+.09*age);
  let radius=abs(x);
  let washWidth=unit*(.045+.12*age);
  let wash=exp(-square(x/washWidth))*exp(-age*4.);
  let jet=exp(-square((radius-.035*unit)/(washWidth*.55)))*exp(-age*8.);
  let edge=radius-(unit*.06+trail*.32);
  let envelope=exp(-square(edge/(unit*.055+trail*.095)));
  let phase=edge/unit*65.+broad*1.4-clock*2.6;
  let crossPhase=(flow.y+flow.x*flow.x/(.35+flow.y)*.7)*31.-clock*3.;
  let crossBand=(1.-smoothstep(.02,.17,radius/(unit+trail)))*exp(-age*3.);
  let crossWave=crossBand*(1.-smoothstep(.6,2.5,fwidth(crossPhase)));
  let crossCrest=pow(.5+.5*cos(crossPhase),6.)*crossWave;
  let resolved=1.-smoothstep(.7,2.8,fwidth(phase));
  let crest=pow(.5+.5*cos(phase),5.)*resolved;
  let bubbles=flow*vec2f(45.,31.)+vec2f(broad*2.,-clock*2.);
  let grain=mix(noise(bubbles),.5,smoothstep(.3,1.,length(fwidth(bubbles))));
  let foam=clamp((wash*.64+jet*.6+envelope*crest*.27+crossCrest*.13)*(.22+.78*smoothstep(.29,.74,broad*.38+grain*.62)),0.,1.);
  let slope=sin(phase)*envelope*resolved*.19;
  let n=normalize(input.upAxis+slope*(sign(x)*input.sideAxis-.32*input.aftAxis)+input.aftAxis*sin(crossPhase)*crossWave*.12);
  let foamLight=vec3f(.22)+uniforms.direct*max(dot(n,uniforms.sun),0.)*.45;
  let toEye=normalize(uniforms.eye-input.surfacePoint);
  let glint=pow(max(dot(n,normalize(uniforms.sun+toEye)),0.),52.)*length(uniforms.direct)*.6;
  let fade=(1.-smoothstep(.54,1.,age))*smoothstep(0.,.006,age)*uniforms.strength;
  let ripple=envelope*resolved*(.11+.23*crest)+crossCrest*.15;
  let opacity=(foam+ripple)*fade;
  if(opacity<.004){discard;}
  let tint=mix(vec3f(.042,.13,.16)+glint,foamLight*vec3f(.8,.91,.90),foam/max(.001,foam+ripple));
  fragmentOutputs.color=vec4f(tint,min(.92,opacity));
 }`;

function surface(name,fragmentSource,uniforms){
 const style=groundStyle({transparent:true,depthWrite:false,uniforms});
 style.userData.createBabylonMaterial=scene=>{
  const material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource},{
   shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv'],needAlphaBlending:true,
   uniforms:['worldViewProjection','world',...Object.keys(uniforms),'sun','direct','eye']
  });
  const sun=scene.getLightByName('Sun'),direction=Vector3.Up(),direct=new Vector3();
  return {material,update(){
   if(uniforms.offset){material.setVector2('offset',uniforms.offset.value);return;}
   if(sun){
    sun.direction.negateToRef(direction).normalize();
    direct.set(sun.diffuse.r,sun.diffuse.g,sun.diffuse.b).scaleInPlace(sun.intensity);
   }
   material.setVector2('span',uniforms.span.value).setFloat('time',uniforms.time.value)
    .setFloat('strength',uniforms.strength.value).setVector3('sun',direction)
    .setVector3('direct',direct).setVector3('eye',scene.activeCamera.position);
  }};
 };
 return style;
}

export function ferryWaterShadow(){
 const material=surface('Waterline shadow',shadowSource,{offset:{value:new Vector2()}});
 const shadow=new GroundPart(plane(195,280),material);
 shadow.name='Waterline shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=.07;shadow.renderOrder=2;
 return shadow;
}

export function createVesselWake(length,width){
 const material=surface('Kelvin wake',wakeSource,{
  time:{value:0},strength:{value:1},span:{value:new Vector2(width,length)}
 });
 const rows=length>160?24:1;
 const mesh=new GroundPart(plane(width,length,1,null,rows),material);
 mesh.geometry.parameters={height:length,width,heightSegments:rows};
 mesh.rotation.x=-Math.PI/2;mesh.position.set(0,.12,-length/2);mesh.renderOrder=3;
 return mesh;
}
