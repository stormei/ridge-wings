import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const varyings=`
 varying point:vec3f;
 varying upright:f32;
 varying margin:vec2f;
`;
const vertexSource=current=>varyings+(current?`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 attribute flowDirection:vec2f;
 attribute waterClearance:f32;
 attribute riverSlope:f32;
`:'')+`
 attribute position:vec3f;
 attribute normal:vec3f;
 attribute uv:vec2f;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  let p=uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.point=p.xyz;
  vertexOutputs.upright=abs(vertexInputs.normal.y);
  ${current?`vertexOutputs.velocity=vertexInputs.flowDirection;
  // Blend over a mesh cell even where the bank rises by metres.
  vertexOutputs.clearance=smoothstep(.0,.22,vertexInputs.waterClearance);
  vertexOutputs.grade=vertexInputs.riverSlope;`:''}
  vertexOutputs.margin=vertexInputs.uv;
  vertexOutputs.position=uniforms.viewProjection*p;
 }`;

const fragmentSource=varyings+lakeNoiseWGSL+`
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let delta=uniforms.eye-p;
  let dist=length(delta);
  let view=normalize(delta);
  let sunlight=uniforms.daylightDir;
  let span=max(length(dpdx(p)),length(dpdy(p)));
  // Suppress reflection as the drape climbs a steep river bank.
  let up=fragmentInputs.upright;
  let fine=1.-smoothstep(.32,1.85,span);
  // Local wind chop drifts across stationary patches of roughness.
  let patchNoise=lakeNoise(p.xz*.083);
  let rippleUV=p.xz+uniforms.seconds*vec2f(.49,.21);
  let chop=lakeNoise(rippleUV*vec2f(.39,.72)+patchNoise*.64);
  let ripple=lakeNoise(rippleUV*vec2f(1.72,2.31)+chop);
  let slope=.081*chop+fine*.129*ripple+.03*patchNoise;
  let n=normalize(vec3f(slope.x,1.,slope.y));
  let ray=reflect(-view,n);
  let fresnel=.035+.53*pow(1.-clamp(dot(n,view),0.,1.),5.);
  let horizon=.19+.08*sin(7.*ray.z)+.033*cos(15.*ray.x);
  let sky=mix(vec3f(.139,.234,.284),vec3f(.066,.132,.19),clamp(ray.y,0.,1.));
  let reflection=mix(vec3f(.037,.066,.045),sky,smoothstep(horizon-.07,horizon+.08,ray.y));
  let depth=fragmentInputs.margin.x;
  let shade=.14+.86*smoothstep(-.07,.43,sunlight.y);
  let bed=mix(vec3f(.054,.076,.054),vec3f(.011,.043,.047),smoothstep(.18,2.65,depth));
  let body=bed*(1.+patchNoise.x*.34+fine*.13*ripple.y);
  let glint=pow(max(dot(ray,sunlight),0.),270.)*max(0.,sunlight.y);
  let rgb=shade*(mix(body,reflection,fresnel)+vec3f(1.,.89,.68)*glint);
  let edge=smoothstep(.17,1.84,depth+patchNoise.y*.28);
  let fade=(1.-smoothstep(1200.,2600.,dist))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y));
  fragmentOutputs.color=vec4f(rgb,.61*edge*fade*smoothstep(.90,.994,up));
 }`;

// One optical model on both the draped WorldCover mesh and the ELVIS ribbons.
// Two phase-offset samples avoid stretching the advected field indefinitely
// where river directions or flow speeds diverge.
export const currentWGSL=lakeNoiseWGSL+`
// A transported tracer is sampled symmetrically along the tangent to form
// filaments. Backtrace in world metres, so turning the river never rotates
// an absolute texture coordinate around the world origin.
fn streamTrace(q:vec2f,axis:vec2f)->vec2f{
 let uv=q*.81;
 return lakeNoise(uv)*.5+(lakeNoise(uv-axis*.62)+lakeNoise(uv+axis*.62))*.25;
}
fn channelWater(p:vec3f,delta:vec3f,sunlight:vec3f,seconds:f32,
 direction:vec2f,grade:f32,depth:f32,edge:f32)->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.09,.72,span);
 let medium=1.-smoothstep(.8,4.,span);
 let view=delta/max(.01,length(delta));
 let ground=lakeNoise(p.xz*.095);
 let current=min(1.,length(direction));
 let axis=direction/max(.001,current);
 let crossFlow=vec2f(-axis.y,axis.x);
 // A bounded Manning-style estimate for a gravel channel. Hydraulic
 // radius is inferred from bank distance, and grade from the centreline.
 let slope=clamp(grade,0.,.08);
 let radius=mix(.10,1.05,depth);
 let speed=min(3.8,pow(radius,2./3.)*sqrt(slope+.00025)/.043);
 let velocity=direction*speed;
 let rough=smoothstep(.002,.022,slope)*current;
 // Offset the reset spatially. A raised cosine has zero derivative
 // at both resets and keeps the two transported samples continuous.
 let phase=fract(seconds*.25+ground.x*.17);
 let other=fract(phase+.5);
 let weight=.5+.5*cos(phase*6.2831853);
 let uvA=p.xz-velocity*(phase-.5)*4.;
 let uvB=p.xz-velocity*(other-.5)*4.;
 let thread=mix(streamTrace(uvA,axis),streamTrace(uvB,axis),weight);
 // Shorter backtraces for capillary detail limit shear at banks.
 let small=fract(seconds*.63+ground.y*.23);
 let uvC=p.xz-velocity*(small-.5)/.63;
 let uvD=p.xz-velocity*(fract(small+.5)-.5)/.63;
 let ripple=mix(lakeNoise(uvC*3.8),lakeNoise(uvD*3.8),.5+.5*cos(small*6.2831853));
 // Standing waves stay over the gravel bars. Foam moves through them.
 let shoal=lakeNoise(p.xz*.38+ground);
 let standing=rough*smoothstep(-.04,.32,shoal.y+ground.x*.43);
 let chop=axis*(thread.x+standing*shoal.x)+crossFlow*thread.y*.59;
 let tilt=(chop*medium*.22+ripple*fine*.116)*(.62+rough*1.4)+axis*slope;
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let fresnel=.0204+.9796*pow(1.-clamp(dot(n,view),0.,1.),5.);
 let horizon=.18+.042*sin(7.*ray.z)+.033*cos(15.*ray.x);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let reflection=mix(vec3f(.035,.058,.036),sky,smoothstep(horizon-.06,horizon+.06,ray.y));
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let gravel=lakeNoise(p.xz*5.7+tilt*1.4);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.72);
 let transmission=exp(-vec3f(1.78,.97,1.25)*(.08+depth*2.9)/sqrt(.44+.56*view.y*view.y));
 let body=mix(vec3f(.009,.047,.049),bed,transmission);
 let scatter=medium*max(0.,thread.x+.35*ripple.y*fine)*current*.12;
 let glint=pow(max(dot(ray,sunlight),0.),mix(420.,95.,rough))*max(0.,sunlight.y);
 let bubbles=smoothstep(.07,.29,thread.y+fine*ripple.x*.24);
 let whitewater=standing*(.36+.64*depth)+rough*.25;
 let froth=medium*bubbles*min(1.,whitewater+current*.06*(1.-depth));
 let rgb=mix(mix(body,reflection,fresnel)+scatter*vec3f(.6,.91,1.)+vec3f(1.,.89,.70)*glint,vec3f(.63,.74,.73),froth);
 let coverage=mix(.46,.93,depth)+.12*fresnel+.12*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,.98)*smoothstep(0.,.86,edge*(1.+ground.y*.36)));
}
`;

const currentFragment=varyings+currentWGSL+`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let delta=uniforms.eye-p;
  // Feather the intersection with raised banks before depth testing cuts
  // a hard silhouette across the coarse terrain triangles.
  let bank=fragmentInputs.margin.x;
  let shore=smoothstep(.1,1.,fragmentInputs.clearance);
  let water=channelWater(p,delta,uniforms.daylightDir,uniforms.seconds,
   fragmentInputs.velocity,fragmentInputs.grade,smoothstep(.1,3.5,bank),bank*.7);
  let fade=(1.-smoothstep(1200.,2600.,length(delta)))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y));
  fragmentOutputs.color=vec4f(water.rgb,water.a*fade*shore*smoothstep(.90,.994,fragmentInputs.upright));
 }`;

export function riverSurface(scene,state){
 const sources={vertexSource:vertexSource(state.current),fragmentSource:state.current?currentFragment:fragmentSource};
 const material=new ShaderMaterial('Bjorli channel water',scene,sources,{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','normal',...(state.current?['flowDirection','riverSlope','waterClearance']:[])],
  uniforms:['world','viewProjection','eye','daylightDir','seconds'],needAlphaBlending:true
 });
 const eye=Vector3.Zero(),sun=Vector3.Zero();
 return {material,update(){
  const e=state.eye,s=state.sunDirection;
  material.setVector3('eye',eye.set(e.x,e.y,e.z));
  material.setVector3('daylightDir',sun.set(s.x,s.y,s.z));
  material.setFloat('seconds',state.time);
 }};
}
