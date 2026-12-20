import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const varyings=`
 varying point:vec3f;
 varying upright:f32;
 varying margin:vec2f;
`;
const vertexSource=varyings+`
 attribute position:vec3f;
 attribute normal:vec3f;
 attribute uv:vec2f;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  let p=uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.point=p.xyz;
  vertexOutputs.upright=abs(vertexInputs.normal.y);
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

export function riverSurface(scene,state){
 const material=new ShaderMaterial('Bjorli channel water',scene,{vertexSource,fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','normal'],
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
