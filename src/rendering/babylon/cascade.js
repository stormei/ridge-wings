import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const shared=`
 varying flow:vec2f;
 varying drop:f32;
`;
const vertexSource=shared+`
 attribute position:vec3f;
 attribute uv:vec2f;
 attribute riverSlope:f32;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  vertexOutputs.position=uniforms.viewProjection*uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.flow=vertexInputs.uv;
  vertexOutputs.drop=vertexInputs.riverSlope;
 }`;
const fragmentSource=shared+lakeNoiseWGSL+`
 uniform seconds:f32;
 uniform daylight:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let uv=fragmentInputs.flow;
  let steep=smoothstep(.08,1.2,fragmentInputs.drop);
  let t=uniforms.seconds;
  let range=length(vec2f(dpdx(uv.y),dpdy(uv.y)));
  let wake=lakeNoise(vec2f(uv.x*5.,uv.y*.073));
  let trail=vec2f(uv.x+wake.x*.09,uv.y*.14-t*1.27);
  let strands=lakeNoise(trail*vec2f(13.,1.));
  let broken=lakeNoise(vec2f(uv.x*31.+strands.x,uv.y*.65-t*3.8));
  let bubbles=lakeNoise(vec2f(uv.x*87.,uv.y*3.-t*7.));
  let fine=1.-smoothstep(.1,1.6,range);
  let width=abs(uv.x*2.-1.);
  let foam=clamp(.53+.28*steep+.42*wake.y+.64*strands.x+
   .55*broken.x*(.3+.7*fine)+.48*bubbles.x*fine-.37*width,0.,1.);
  let alpha=1.-smoothstep(.52,1.,width+.35*wake.y+.25*broken.y);
  let water=mix(vec3f(.20,.40,.43),vec3f(.94,.98,1.),foam);
  fragmentOutputs.color=vec4f(water*uniforms.daylight,alpha*(.7+.28*foam));
 }`;

// Mardalsfossen uses elapsed travel time along the water instead of metres.
const snowmelt=shared+lakeNoiseWGSL+`
 uniform seconds:f32;
 uniform daylight:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let uv=fragmentInputs.flow;
  let t=uniforms.seconds;
  let grade=fragmentInputs.drop;
  let footprint=length(vec2f(dpdx(uv.y),dpdy(uv.y)));
  let x=2.*uv.x-1.;
  if(grade<0.){
   let y=uv.y-128.;
   let p=vec2f(x,y*2.-1.);
   let wind=vec2f(t*.063,t*.21);
   let swirl=lakeNoise(p*2.4-wind+grade*17.);
   let billow=lakeNoise(p*5.7+swirl*1.8-wind*1.7+grade*7.);
   let grain=lakeNoise(p*16.+billow*2.-wind*3.2);
   let density=1.-smoothstep(.08,1.,length(p+swirl*.38)+billow.x*.31+grain.y*.17);
   let light=vec3f(.78,.88,.95)+.15*swirl.x+.09*billow.y;
   fragmentOutputs.color=vec4f(light*uniforms.daylight,density*(.23+.21*billow.x));
  }else{
   let fall=step(1.,grade);
   let edge=step(3.,grade);
   let descent=fract(grade)*fall;
   let time=uv.y-t;
   let drift=lakeNoise(vec2f(uv.x*3.5,time*.83));
   let u=uv.x+drift.x*(.041+.108*descent)+.026*sin(uv.y*3.+t*.63);
   let ropes=lakeNoise(vec2f(u*15.,time*1.8));
   let streaks=lakeNoise(vec2f(u*43.+ropes.y*1.6,time*5.));
   let grit=lakeNoise(vec2f(u*91.,time*16.));
   let detail=1.-smoothstep(.024,.23,footprint);
   let bubbles=streaks.x*.34+grit.x*.35*detail;
   let air=clamp(.46+.34*fall+.22*min(grade,1.)+.32*drift.y+.49*ropes.x+bubbles,0.,1.);
   let rim=abs(x+(.22+.27*descent)*drift.x+.19*ropes.y+.15*streaks.y);
   let mask=1.-smoothstep(.36-.15*descent,1.,rim);
   let foam=mix(vec3f(.22,.48,.53),vec3f(.98,.995,1.),air);
   let alpha=mask*clamp(.89+.4*ropes.x+bubbles-.24*descent-.32*edge,.04,1.);
   fragmentOutputs.color=vec4f(foam*uniforms.daylight,alpha);
  }
 }
`;

export function cascadeSurface(scene,state,highFlow=false){
 const material=new ShaderMaterial('ENLB falling water',scene,{vertexSource,fragmentSource:highFlow?snowmelt:fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','riverSlope'],
  uniforms:['world','viewProjection','seconds','daylight'],needAlphaBlending:true
 });
 material.backFaceCulling=false;
 return {material,update(){
  material.setFloat('seconds',state.seconds);
  material.setFloat('daylight',Math.min(1,Math.max(.13,.53+state.sun.y)));
 }};
}
