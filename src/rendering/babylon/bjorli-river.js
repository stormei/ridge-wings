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
 varying grade:f32;
 varying velocity:vec2f;
 attribute flowDirection:vec2f;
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
  vertexOutputs.grade=max(0.,dot(vertexInputs.normal.xz,vertexInputs.flowDirection));`:''}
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
fn channelWater(p:vec3f,delta:vec3f,sunlight:vec3f,seconds:f32,
 direction:vec2f,grade:f32,depth:f32,edge:f32)->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.16,1.3,span);
 let medium=1.-smoothstep(1.2,6.,span);
 let dist=length(delta);
 let view=delta/max(.01,dist);
 let ground=lakeNoise(p.xz*.095);
 let current=min(1.,length(direction));
 let rough=smoothstep(.005,.055,grade)*current;
 let velocity=direction*mix(.38,1.,depth)*(.94+2.35*rough);
 let a=fract(seconds*.25);
 let b=fract(a+.5);
 let uvA=p.xz-velocity*(a-.5)*4.;
 let uvB=p.xz-velocity*(b-.5)*4.;
 let weight=abs(a*2.-1.);
 let chop=mix(lakeNoise(uvA*.52+ground),lakeNoise(uvB*.52+ground),weight);
 let ripple=mix(lakeNoise(uvA*2.7+chop),lakeNoise(uvB*2.7+chop),weight);
 let tilt=(chop*medium*.126+ripple*fine*.172+ground*.036)*(.76+rough*1.7);
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let fresnel=.0204+.9796*pow(1.-clamp(dot(n,view),0.,1.),5.);
 let horizon=.18+.042*sin(7.*ray.z)+.033*cos(15.*ray.x);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let reflection=mix(vec3f(.035,.058,.036),sky,smoothstep(horizon-.06,horizon+.06,ray.y));
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let gravel=lakeNoise(p.xz*5.7+tilt*1.4);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.72);
 let transmission=exp(-vec3f(1.78,.97,1.25)*(.12+depth*3.6));
 let body=mix(vec3f(.009,.047,.049),bed,transmission);
 let glint=pow(max(dot(ray,sunlight),0.),mix(420.,95.,rough))*max(0.,sunlight.y);
 let riffle=smoothstep(.08,.39,chop.y+fine*ripple.x*.36+ground.x*.31);
 let rapids=rough*(.58+.42*depth);
 let froth=medium*riffle*min(1.,rapids+current*.11*(1.-depth));
 let rgb=mix(mix(body,reflection,fresnel)+vec3f(1.,.89,.70)*glint,vec3f(.63,.74,.73),froth);
 let coverage=mix(.31,.86,depth)+.12*fresnel+.12*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,.98)*smoothstep(.02,.95,edge+ground.y*.23));
}
`;

const currentFragment=varyings+currentWGSL+`
 varying grade:f32;
 varying velocity:vec2f;
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let delta=uniforms.eye-p;
  let bank=fragmentInputs.margin.x;
  let water=channelWater(p,delta,uniforms.daylightDir,uniforms.seconds,
   fragmentInputs.velocity,fragmentInputs.grade,smoothstep(.1,3.5,bank),bank*.7);
  let fade=(1.-smoothstep(1200.,2600.,length(delta)))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y));
  fragmentOutputs.color=vec4f(water.rgb,water.a*fade*smoothstep(.90,.994,fragmentInputs.upright));
 }`;

export function riverSurface(scene,state){
 const sources={vertexSource:vertexSource(state.current),fragmentSource:state.current?currentFragment:fragmentSource};
 const material=new ShaderMaterial('Bjorli channel water',scene,sources,{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','normal',...(state.current?['flowDirection']:[])],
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
